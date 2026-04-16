#!/usr/bin/env python3
"""
Offline Training Script — CNIAP ML Pipeline
============================================
Run the full ML training pipeline from any machine with direct DB access.
Intended for use on high-RAM/GPU workstations to train larger models and
push them back to the production server.

Modes
-----
  online   : Connect to the production DB directly (or via SSH tunnel)
  dry-run  : Validate configuration & DB connectivity only

Quick start
-----------
  # SSH tunnel in another terminal:
  ssh -L 5432:localhost:5432 user@10.200.0.254

  # Run training against tunnelled DB:
  cd backend
  DATABASE_URL="postgresql+asyncpg://cniap:pass@localhost:5432/db_cniap" \
      python scripts/train_offline.py --device auto --max-hours 4

  # After training, push models to production container:
  docker cp models_offline/. cniap-v2-core-backend-v2:/app/models/
  # Then reload: POST /api/v1/ai/models/train (no restart needed)

GPU / CUDA
----------
  The current Tier 3 LSTM/Autoencoder trains on CPU only.
  To prepare for GPU training locally:
    pip install torch --index-url https://download.pytorch.org/whl/cu128
  Pass --device cuda and the script will configure PyTorch accordingly.
  GPU-aware training passes are planned for a future sprint.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import os
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

# ---------------------------------------------------------------------------
# Bootstrap: add backend root to PYTHONPATH so we can import app modules
# ---------------------------------------------------------------------------
SCRIPT_DIR = Path(__file__).resolve().parent
BACKEND_ROOT = SCRIPT_DIR.parent
sys.path.insert(0, str(BACKEND_ROOT))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
    stream=sys.stdout,
)
log = logging.getLogger("train_offline")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def _parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="CNIAP offline ML training pipeline",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    p.add_argument(
        "--db-url",
        default=os.getenv("DATABASE_URL", ""),
        metavar="URL",
        help="asyncpg DB URL (default: $DATABASE_URL)",
    )
    p.add_argument(
        "--output-dir",
        default=os.getenv("MODELS_DIR", str(BACKEND_ROOT / "models_offline")),
        metavar="DIR",
        help="Where to save trained model files (default: ./models_offline/)",
    )
    p.add_argument(
        "--device",
        choices=["cuda", "cpu", "auto"],
        default=os.getenv("ML_DEVICE", "auto"),
        help="Compute device. 'auto' uses CUDA if available (default: auto)",
    )
    p.add_argument(
        "--max-hours",
        type=int,
        default=4,
        help="Pipeline time budget in hours (default: 4)",
    )
    p.add_argument(
        "--min-ram-mb",
        type=int,
        default=512,
        help="Min free RAM required to start training (default: 512 MB)",
    )
    p.add_argument(
        "--max-cpu",
        type=float,
        default=95.0,
        help="Max CPU%% load allowed (default: 95 — permissive for dedicated machines)",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate config and DB connection only — do not train",
    )
    p.add_argument(
        "--quiet",
        action="store_true",
        help="Reduce log verbosity",
    )
    return p.parse_args()


# ---------------------------------------------------------------------------
# GPU / Device setup
# ---------------------------------------------------------------------------

def _setup_device(requested: str) -> str:
    """Resolve and configure the compute device.  Returns 'cuda' or 'cpu'."""
    try:
        import torch
    except ImportError:
        log.error("PyTorch not installed. Install with:")
        log.error("  pip install torch  (CPU-only)")
        log.error("  pip install torch --index-url https://download.pytorch.org/whl/cu128  (CUDA)")
        sys.exit(1)

    if requested == "auto":
        device = "cuda" if torch.cuda.is_available() else "cpu"
    else:
        device = requested

    if device == "cuda":
        if not torch.cuda.is_available():
            log.warning("CUDA requested but not available — falling back to CPU")
            device = "cpu"
        else:
            name = torch.cuda.get_device_name(0)
            vram_gb = torch.cuda.get_device_properties(0).total_memory / 1e9
            log.info("GPU: %s  (%.1f GB VRAM)", name, vram_gb)
            torch.backends.cudnn.benchmark = True

    n_cpu = os.cpu_count() or 8
    torch.set_num_threads(n_cpu)
    torch.set_num_interop_threads(min(n_cpu, 4))
    log.info("Training device: %s  |  CPU threads: %d", device, n_cpu)
    return device


# ---------------------------------------------------------------------------
# Resource guard patcher
# ---------------------------------------------------------------------------

def _relax_resource_guard(min_ram_mb: int, max_cpu: float) -> None:
    """
    Override the conservative production resource thresholds so training
    is not deferred on a dedicated workstation.
    """
    try:
        from app.domains.ai.ml.training_service import ResourceGuard

        _min_ram = min_ram_mb
        _max_cpu = max_cpu

        @staticmethod  # type: ignore[misc]
        def _patched_check(
            min_ram_mb: int = _min_ram,
            max_cpu: float = _max_cpu,
        ) -> tuple[bool, str]:
            ram = ResourceGuard.get_available_ram_mb()
            cpu = ResourceGuard.get_cpu_percent()
            if ram < _min_ram:
                return False, f"Insufficient RAM: {ram:.0f}MB < {_min_ram}MB"
            if cpu > _max_cpu:
                return False, f"CPU too busy: {cpu:.1f}% > {_max_cpu}%"
            return True, f"OK: {ram:.0f}MB RAM, {cpu:.1f}% CPU"

        ResourceGuard.check_resources = _patched_check  # type: ignore[method-assign]
        ResourceGuard._threads_set = True  # Prevent service from resetting torch threads
        log.info("ResourceGuard → min_ram=%dMB  max_cpu=%.0f%%", _min_ram, _max_cpu)
    except Exception as exc:
        log.warning("Could not patch ResourceGuard: %s", exc)


# ---------------------------------------------------------------------------
# Environment wiring
# ---------------------------------------------------------------------------

def _configure_environment(args: argparse.Namespace, output_dir: Path) -> None:
    """
    Set environment variables read by app.core.config.Settings.
    Must be called BEFORE importing Settings or app modules.
    """
    if args.db_url:
        os.environ["DATABASE_URL"] = args.db_url
        os.environ["ASYNC_DATABASE_URL"] = args.db_url

    os.environ["MODELS_DIR"] = str(output_dir)
    os.environ.setdefault("APP_ENV", "development")
    os.environ.setdefault("SENTRY_DSN", "")            # Disable Sentry offline
    os.environ.setdefault("ML_TRAINING_MIN_RAM_MB", str(args.min_ram_mb))
    os.environ.setdefault("ML_TRAINING_MAX_CPU_PERCENT", str(int(args.max_cpu)))


# ---------------------------------------------------------------------------
# Core run
# ---------------------------------------------------------------------------

async def run(args: argparse.Namespace) -> int:
    """Execute the training pipeline.  Returns exit code (0 = success)."""
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    if not args.db_url:
        log.error(
            "No DATABASE_URL provided.\n"
            "  --db-url postgresql+asyncpg://user:pass@host:5432/db_cniap\n"
            "  OR: export DATABASE_URL=..."
        )
        return 1

    _configure_environment(args, output_dir)
    device = _setup_device(args.device)
    _relax_resource_guard(args.min_ram_mb, args.max_cpu)

    # ----- Dry-run: validate DB only -----
    if args.dry_run:
        log.info("[DRY RUN] Testing DB connection: %s", args.db_url[:72])
        try:
            from sqlalchemy import text
            from sqlalchemy.ext.asyncio import create_async_engine

            engine = create_async_engine(args.db_url, pool_size=1, max_overflow=0)
            async with engine.connect() as conn:
                row = (await conn.execute(text("SELECT current_database(), version()"))).fetchone()
                log.info("[DRY RUN] Connected. DB=%s  ver=%s", row[0], row[1][:40])
            await engine.dispose()
        except Exception as exc:
            log.error("[DRY RUN] DB connection failed: %s", exc)
            return 1
        log.info("[DRY RUN] All checks passed — no models trained.")
        return 0

    # ----- Import training service (after env configured) -----
    try:
        from app.domains.ai.ml.training_service import ml_training_service
    except Exception as exc:
        log.exception("Failed to import MLTrainingService: %s", exc)
        return 1

    # Override model output directory
    try:
        from app.domains.ai.ml.persistence import model_persistence
        model_persistence.model_dir = output_dir
        log.info("Model output directory: %s", output_dir)
    except Exception as exc:
        log.warning("Could not override model_persistence.model_dir: %s", exc)

    log.info("Starting full training pipeline…")
    wall_t0 = time.perf_counter()

    try:
        result = await ml_training_service.run_full_training_pipeline(
            max_hours=args.max_hours,
        )
    except Exception as exc:
        log.exception("Unhandled exception in training pipeline: %s", exc)
        return 1

    elapsed = time.perf_counter() - wall_t0
    _print_result(result, elapsed, device)

    if result.get("status") == "deferred":
        log.error("Pipeline deferred (resource check failed).  Exit code 2.")
        return 2

    saved = sorted(output_dir.glob("*.joblib")) + sorted(output_dir.glob("*.pt"))
    if saved:
        log.info("\n%d model file(s) saved:", len(saved))
        for f in saved:
            log.info("  %-48s  %6.1f MB", f.name, f.stat().st_size / 1_048_576)
        _print_deploy_instructions(output_dir)
    else:
        log.warning(
            "No model files found in %s — "
            "the pipeline may store them in the DB only or training was skipped.",
            output_dir,
        )

    return 0


# ---------------------------------------------------------------------------
# Printers
# ---------------------------------------------------------------------------

def _print_result(result: dict, elapsed: float, device: str) -> None:
    log.info("\n%s", "=" * 64)
    log.info("  TRAINING COMPLETE")
    log.info("=" * 64)
    log.info("  Device   : %s", device)
    log.info("  Elapsed  : %.1fs  (%.1f min)", elapsed, elapsed / 60)
    log.info("  Status   : %s", result.get("status", "—"))
    for phase, info in result.get("phases", {}).items():
        status = info.get("status", str(info)) if isinstance(info, dict) else str(info)
        icon = "✅" if any(w in str(status).lower() for w in ("success", "ok")) else "⚠️"
        log.info("    %s  %-28s %s", icon, phase, status)
    log.info("=" * 64)


def _print_deploy_instructions(output_dir: Path) -> None:
    log.info("\n%s", "-" * 64)
    log.info("  DEPLOY TO PRODUCTION")
    log.info("-" * 64)
    log.info("  Option A — same host (docker cp):")
    log.info(
        "    docker cp %s/. cniap-v2-core-backend-v2:/app/models/",
        output_dir,
    )
    log.info("  Option B — remote server via SCP then docker cp:")
    log.info(
        "    scp -r %s/ user@SERVER:/tmp/offline_models/ && \\",
        output_dir,
    )
    log.info(
        "    ssh user@SERVER 'docker cp /tmp/offline_models/. cniap-v2-core-backend-v2:/app/models/'"
    )
    log.info("  Reload models (no restart needed):")
    log.info(
        "    curl -X POST https://cniap.acc.politala.ac.id/api/v1/ai/models/train \\"
    )
    log.info("         -H 'Authorization: Bearer <token>'")
    log.info("-" * 64)


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

def main() -> None:
    args = _parse_args()
    if args.quiet:
        logging.getLogger().setLevel(logging.WARNING)

    log.info("CNIAP Offline Training Script  |  %s", datetime.now(UTC).isoformat())
    log.info("Backend root: %s", BACKEND_ROOT)

    sys.exit(asyncio.run(run(args)))


if __name__ == "__main__":
    main()
