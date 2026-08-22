"""One-shot rebuild of the radius:v2:* projection from authoritative radacct.

ADR-0004 Fase 5 operational tool. Safe to re-run: reconciliation is idempotent.

Usage (inside backend env):
    python -m scripts.rebuild_radius_v2_projection            # observe only
    python -m scripts.rebuild_radius_v2_projection --repair   # align Redis to PG
"""

# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Operational CLI to bootstrap/repair the shadow projection.
# REASON      : Fase 5 requires a populated radius:v2:* namespace before any
#               reader cutover; reconciler already implements the logic.
# RISK        : With --repair it mutates only radius:v2:* keys; legacy keys and
#               PostgreSQL are never touched.
# MITIGATION  : Default is observe-only; keys are disposable/rebuildable.
# TESTING     : Executed against dev during Fase 5 rollout.
# APPROVAL    : Randy Hartono Setiawan
# REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
# ============================================================

from __future__ import annotations

import argparse
import asyncio


async def main(repair: bool) -> None:
    # Import cross-domain models so SQLModel mappers (Nas -> Site) resolve
    # outside of the full FastAPI runtime.
    from app.domains.radius.services.accounting_projection_consumer import (
        accounting_projection_consumer,
    )
    from app.domains.topology.models import topology as _topology_models  # noqa: F401

    from app.core.cache import cache

    await cache.init_cache()
    try:
        await accounting_projection_consumer.reconcile_once(repair=repair)
    finally:
        await cache.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--repair",
        action="store_true",
        help="Apply missing/stale fixes to radius:v2:* (default: observe-only).",
    )
    args = parser.parse_args()
    asyncio.run(main(args.repair))
