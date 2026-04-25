"""ML Model Persistence Manager.

[ENTERPRISE] Handles model serialization, versioning, and registry integration.

Responsibilities:
    1. Save/load PyTorch models (.pt) and sklearn models (.joblib)
    2. Register models in analytics_model_registry table
    3. Track training jobs in analytics_training_jobs table
    4. Manage model file lifecycle (retention, cleanup)
    5. Atomic model promotion (old→inactive, new→active)

Storage Layout:
    /app/models/
    ├── anomaly/
    │   ├── isolation_forest_v1.0.0.joblib
    │   └── anomaly_autoencoder_v1.0.0.pt
    ├── forecast/
    │   ├── traffic_lstm_v1.0.0.pt
    │   └── traffic_lstm_v1.0.0_scaler.json
    └── metadata/
        └── training_history.json

[SECURE SDLC] Models are only loaded from trusted local path, never from URLs.
"""

import json
import math
import os
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
from structlog import get_logger

logger = get_logger("ai.ml.persistence")


def _sanitize_for_json(obj: Any) -> Any:
    """Recursively convert numpy types and non-finite floats for JSON/JSONB."""
    if isinstance(obj, dict):
        return {k: _sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_sanitize_for_json(v) for v in obj]
    if isinstance(obj, np.floating | np.integer):
        obj = obj.item()
    if isinstance(obj, float) and (math.isinf(obj) or math.isnan(obj)):
        return None
    return obj


class ModelPersistenceManager:
    """[ENTERPRISE] ML Model Persistence Manager.

    Manages the full lifecycle of ML models:
    save → register → promote → serve → retire → cleanup
    """

    def __init__(self, model_dir: str | None = None) -> None:
        from app.core.config import settings

        self.model_dir = Path(model_dir or settings.ML_MODEL_DIR)
        self._ensure_directories()

    def _ensure_directories(self) -> None:
        """Create model storage directories if they don't exist.

        Falls back to a writable temp path when the configured path is not
        writable in the current runtime (for example local test execution).
        """
        try:
            for subdir in ["anomaly", "forecast", "metadata"]:
                (self.model_dir / subdir).mkdir(parents=True, exist_ok=True)
        except PermissionError:
            import tempfile

            fallback_dir = Path(
                os.getenv(
                    "ML_MODEL_DIR_FALLBACK",
                    f"{tempfile.gettempdir()}/cniap_models",
                ),
            )
            self.model_dir = fallback_dir
            for subdir in ["anomaly", "forecast", "metadata"]:
                (self.model_dir / subdir).mkdir(parents=True, exist_ok=True)
            logger.info(
                "ai.ml.persistence.model_dir_fallback",
                model_dir=str(self.model_dir),
            )

    # ==========================================================================
    # SKLEARN MODEL PERSISTENCE (IsolationForest, LOF)
    # ==========================================================================

    def save_sklearn_model(
        self,
        model: Any,
        model_name: str,
        version: str,
        subdirectory: str = "anomaly",
    ) -> str:
        """Save sklearn model using joblib.

        Args:
            model: Fitted sklearn model
            model_name: e.g., "isolation_forest"
            version: e.g., "v1.0.0"
            subdirectory: Storage subdirectory

        Returns:
            File path of saved model

        """
        import joblib

        filename = f"{model_name}_{version}.joblib"
        filepath = self.model_dir / subdirectory / filename

        joblib.dump(model, filepath)
        logger.info(
            "ai.ml.model.saved",
            model_name=model_name,
            version=version,
            path=str(filepath),
            size_mb=round(filepath.stat().st_size / 1_048_576, 2),
        )
        return str(filepath)

    def load_sklearn_model(
        self,
        model_name: str,
        version: str,
        subdirectory: str = "anomaly",
    ) -> Any:
        """Load sklearn model from joblib.

        Returns:
            Fitted sklearn model or None if not found

        """
        import joblib

        filename = f"{model_name}_{version}.joblib"
        filepath = self.model_dir / subdirectory / filename

        if not filepath.exists():
            logger.warning("ai.ml.model.not_found", path=str(filepath))
            return None

        model = joblib.load(filepath)
        logger.info("ai.ml.model.loaded", model_name=model_name, version=version)
        return model

    # ==========================================================================
    # PYTORCH MODEL PERSISTENCE (LSTM, GRU, Autoencoder)
    # ==========================================================================

    def save_pytorch_model(
        self,
        model: Any,
        model_name: str,
        version: str,
        metadata: dict[str, Any] | None = None,
        subdirectory: str = "forecast",
    ) -> str:
        """Save PyTorch model state dict + metadata.

        Args:
            model: PyTorch nn.Module
            model_name: e.g., "traffic_lstm"
            version: e.g., "v1.0.0"
            metadata: Extra metadata (scaler params, hyperparams, etc.)
            subdirectory: Storage subdirectory

        Returns:
            File path of saved model

        """
        from app.domains.ai.ml.networks import is_torch_available

        if not is_torch_available():
            msg = "PyTorch not available"
            raise RuntimeError(msg)

        import torch

        filename = f"{model_name}_{version}.pt"
        filepath = self.model_dir / subdirectory / filename

        # Save model checkpoint with full training context
        checkpoint = {
            "model_state_dict": model.state_dict(),
            "model_class": model.__class__.__name__,
            "metadata": metadata or {},
            "saved_at": datetime.now(UTC).isoformat(),
            "pytorch_version": torch.__version__,
        }

        torch.save(checkpoint, filepath)
        logger.info(
            "ai.ml.pytorch.saved",
            model_name=model_name,
            version=version,
            path=str(filepath),
            size_mb=round(filepath.stat().st_size / 1_048_576, 2),
        )
        return str(filepath)

    def save_onnx_model(
        self,
        model: Any,
        model_name: str,
        version: str,
        dummy_input: Any,
        subdirectory: str = "forecast",
    ) -> str:
        """Export PyTorch model to ONNX format.

        Args:
            model: PyTorch nn.Module
            model_name: Base name for file
            version: Version string
            dummy_input: Example input tensor for tracing
            subdirectory: Storage path

        Returns:
            File path of saved ONNX model

        """
        from app.domains.ai.ml.networks import is_onnx_available, is_torch_available

        if not is_torch_available() or not is_onnx_available():
            msg = "Torch or ONNX not available"
            raise RuntimeError(msg)

        import torch

        filename = f"{model_name}_{version}.onnx"
        filepath = self.model_dir / subdirectory / filename

        # Export to ONNX
        model.eval()
        torch.onnx.export(
            model,
            dummy_input,
            str(filepath),
            export_params=True,
            opset_version=17,  # Standard for 2026 compatibility
            do_constant_folding=True,
            input_names=["input"],
            output_names=["output"],
            dynamic_axes={
                "input": {0: "batch_size"},
                "output": {0: "batch_size"},
            },
        )

        logger.info(
            "ai.ml.onnx.exported",
            model_name=model_name,
            version=version,
            path=str(filepath),
            size_mb=round(filepath.stat().st_size / 1_048_576, 2),
        )
        return str(filepath)

    def load_pytorch_model(
        self,
        model_class: type,
        model_name: str,
        version: str,
        subdirectory: str = "forecast",
        **model_kwargs: Any,
    ) -> tuple[Any, dict[str, Any]] | None:
        """Load PyTorch model from checkpoint.

        Args:
            model_class: The nn.Module class to instantiate
            model_name: Model name
            version: Version string
            subdirectory: Storage path
            **model_kwargs: Arguments for model class constructor

        Returns:
            (model, metadata) tuple or None if not found

        """
        from app.domains.ai.ml.networks import is_torch_available

        if not is_torch_available():
            return None

        import torch

        filename = f"{model_name}_{version}.pt"
        filepath = self.model_dir / subdirectory / filename

        if not filepath.exists():
            logger.warning("ai.ml.pytorch.not_found", path=str(filepath))
            return None

        checkpoint = torch.load(filepath, map_location="cpu", weights_only=False)

        # Instantiate model and load weights
        model = model_class(**model_kwargs)
        model.load_state_dict(checkpoint["model_state_dict"])
        model.eval()

        metadata = checkpoint.get("metadata", {})
        logger.info(
            "ai.ml.pytorch.loaded",
            model_name=model_name,
            version=version,
            class_name=checkpoint.get("model_class"),
        )
        return model, metadata

    def load_onnx_session(
        self,
        model_name: str,
        version: str,
        subdirectory: str = "forecast",
    ) -> Any | None:
        """Load ONNX model as an InferenceSession.

        Returns:
            onnxruntime.InferenceSession or None if not found

        """
        from app.domains.ai.ml.networks import is_onnx_available

        if not is_onnx_available():
            return None

        import onnxruntime as ort

        filename = f"{model_name}_{version}.onnx"
        filepath = self.model_dir / subdirectory / filename

        if not filepath.exists():
            # Check for generic filename without version if needed,
            # but enterprise standard requires versioning.
            logger.debug("ai.ml.onnx.not_found", path=str(filepath))
            return None

        try:
            # CPU-Only provider optimized for enterprise server env
            session = ort.InferenceSession(
                str(filepath),
                providers=["CPUExecutionProvider"],
            )
            logger.info("ai.ml.onnx.session_created", model=model_name, version=version)
            return session
        except Exception as e:
            logger.exception("ai.ml.onnx.session_failed", error=str(e))
            return None

    # ==========================================================================
    # SCALER PERSISTENCE
    # ==========================================================================

    def save_scaler(
        self,
        scaler_dict: dict[str, Any],
        model_name: str,
        version: str,
        subdirectory: str = "forecast",
    ) -> str:
        """Save feature scaler as JSON."""
        filename = f"{model_name}_{version}_scaler.json"
        filepath = self.model_dir / subdirectory / filename

        with filepath.open("w") as f:
            json.dump(scaler_dict, f, indent=2)

        logger.info("ai.ml.scaler.saved", path=str(filepath))
        return str(filepath)

    def load_scaler(
        self,
        model_name: str,
        version: str,
        subdirectory: str = "forecast",
    ) -> dict[str, Any] | None:
        """Load feature scaler from JSON."""
        filename = f"{model_name}_{version}_scaler.json"
        filepath = self.model_dir / subdirectory / filename

        if not filepath.exists():
            return None

        with filepath.open() as f:
            return json.load(f)

    # ==========================================================================
    # REGISTRY INTEGRATION
    # ==========================================================================

    async def register_model(
        self,
        session: Any,
        *,
        model_name: str,
        model_type: str,
        version: str,
        algorithm: str,
        file_path: str,
        parameters: dict[str, Any] | None = None,
        training_metadata: dict[str, Any] | None = None,
        activate: bool = True,
    ) -> int:
        """Register trained model in analytics_model_registry.

        Args:
            session: AsyncSession
            model_name: Unique model identifier
            model_type: ANOMALY, FORECAST, CLUSTERING, SCORING
            version: Semantic version
            algorithm: Algorithm name
            file_path: Path to model file
            parameters: Hyperparameters JSONB
            training_metadata: Training stats JSONB
            activate: Set as active model (deactivates previous)

        Returns:
            Registry ID

        """
        from sqlmodel import select, update

        from app.domains.analytics.models.analytics_meta_model import (
            AnalyticsModelRegistry,
            ModelType,
        )

        model_type_enum = ModelType(model_type.lower())

        if activate:
            # Deactivate previous active model of same type/name pattern
            stmt = (
                update(AnalyticsModelRegistry)
                .where(
                    AnalyticsModelRegistry.model_type == model_type_enum,
                    AnalyticsModelRegistry.model_name.startswith(
                        model_name.split("_v", maxsplit=1)[0],
                    ),
                    AnalyticsModelRegistry.is_active.is_(True),
                )
                .values(is_active=False)
            )
            await session.execute(stmt)

        # Check if this exact name already exists (upsert)
        existing_stmt = select(AnalyticsModelRegistry).where(
            AnalyticsModelRegistry.model_name == model_name,
        )
        result = await session.execute(existing_stmt)
        existing = result.scalar_one_or_none()

        if existing:
            # Update existing
            existing.version = version
            existing.algorithm = algorithm
            existing.file_path = file_path
            existing.parameters = _sanitize_for_json(parameters or {})
            existing.training_metadata = _sanitize_for_json(training_metadata or {})
            existing.is_active = activate
            existing.trained_at = datetime.now(UTC)
            session.add(existing)
            await session.flush()
            registry_id = existing.id
        else:
            # Create new
            registry = AnalyticsModelRegistry(
                model_name=model_name,
                model_type=model_type_enum,
                version=version,
                algorithm=algorithm,
                file_path=file_path,
                parameters=_sanitize_for_json(parameters or {}),
                training_metadata=_sanitize_for_json(training_metadata or {}),
                is_active=activate,
                trained_at=datetime.now(UTC),
                created_by="ml_training_pipeline",
            )
            session.add(registry)
            await session.flush()
            registry_id = registry.id

        logger.info(
            "ai.ml.model.registered",
            model_name=model_name,
            version=version,
            active=activate,
            registry_id=registry_id,
        )
        return registry_id

    async def get_active_model_info(
        self,
        session: Any,
        model_type: str,
        name_prefix: str | None = None,
    ) -> dict[str, Any] | None:
        """Get active model info from registry.

        Returns:
            Dict with model_name, version, file_path, parameters, training_metadata
            or None if no active model found

        """
        from sqlmodel import select

        from app.domains.analytics.models.analytics_meta_model import (
            AnalyticsModelRegistry,
            ModelType,
        )

        model_type_enum = ModelType(model_type.lower())

        stmt = select(AnalyticsModelRegistry).where(
            AnalyticsModelRegistry.model_type == model_type_enum,
            AnalyticsModelRegistry.is_active.is_(True),
        )

        if name_prefix:
            stmt = stmt.where(
                AnalyticsModelRegistry.model_name.startswith(name_prefix),
            )

        stmt = stmt.order_by(AnalyticsModelRegistry.trained_at.desc()).limit(1)

        result = await session.execute(stmt)
        model = result.scalar_one_or_none()

        if not model:
            return None

        return {
            "id": model.id,
            "model_name": model.model_name,
            "version": model.version,
            "algorithm": model.algorithm,
            "file_path": model.file_path,
            "parameters": model.parameters,
            "training_metadata": model.training_metadata,
            "trained_at": model.trained_at.isoformat() if model.trained_at else None,
        }

    # ==========================================================================
    # TRAINING JOB TRACKING
    # ==========================================================================

    async def create_training_job(
        self,
        session: Any,
        *,
        job_name: str,
        model_type: str,
        algorithm: str,
        parameters: dict[str, Any] | None = None,
        data_config: dict[str, Any] | None = None,
    ) -> int:
        """Create a training job record."""
        from app.domains.analytics.models.analytics_meta_model import (
            AnalyticsTrainingJob,
            ModelType,
        )

        job = AnalyticsTrainingJob(
            job_name=job_name,
            model_type=ModelType(model_type.lower()),
            algorithm=algorithm,
            status="pending",
            progress_percent=0.0,
            parameters=_sanitize_for_json(parameters or {}),
            data_config=_sanitize_for_json(data_config or {}),
            scheduled_at=datetime.now(UTC),
            created_by="ml_training_pipeline",
        )
        session.add(job)
        await session.flush()

        logger.info("ai.ml.job.created", job_id=job.id, job_name=job_name)
        return job.id

    async def update_training_job(
        self,
        session: Any,
        job_id: int,
        *,
        status: str | None = None,
        progress_percent: float | None = None,
        metrics: dict[str, Any] | None = None,
        error_message: str | None = None,
        model_registry_id: int | None = None,
        started_at: datetime | None = None,
        completed_at: datetime | None = None,
    ) -> None:
        """Update training job status."""
        from sqlmodel import select

        from app.domains.analytics.models.analytics_meta_model import (
            AnalyticsTrainingJob,
        )

        stmt = select(AnalyticsTrainingJob).where(AnalyticsTrainingJob.id == job_id)
        result = await session.execute(stmt)
        job = result.scalar_one_or_none()

        if not job:
            logger.error("ai.ml.job.not_found", job_id=job_id)
            return

        if status is not None:
            job.status = status
        if progress_percent is not None:
            job.progress_percent = progress_percent
        if metrics is not None:
            job.metrics = _sanitize_for_json(metrics)
        if error_message is not None:
            job.error_message = error_message
        if model_registry_id is not None:
            job.model_registry_id = model_registry_id
        if started_at is not None:
            job.started_at = started_at
        if completed_at is not None:
            job.completed_at = completed_at

        session.add(job)
        await session.flush()

    # ==========================================================================
    # CLEANUP
    # ==========================================================================

    def cleanup_old_models(self, retention_days: int = 30) -> int:
        """Remove model files older than retention period.

        Returns:
            Number of files removed

        """
        cutoff = datetime.now(UTC) - timedelta(days=retention_days)
        removed = 0

        for subdir in ["anomaly", "forecast"]:
            dir_path = self.model_dir / subdir
            if not dir_path.exists():
                continue

            for filepath in dir_path.iterdir():
                if filepath.is_file():
                    mtime = datetime.fromtimestamp(filepath.stat().st_mtime, tz=UTC)
                    if mtime < cutoff:
                        filepath.unlink()
                        removed += 1
                        logger.info(
                            "ai.ml.model.cleaned",
                            path=str(filepath),
                            age_days=(datetime.now(UTC) - mtime).days,
                        )

        return removed


# Singleton
model_persistence = ModelPersistenceManager()
