"""ML Training Service — Deep Learning Pipeline.

[ENTERPRISE] Central service for training all ML models.

Architecture:
    ┌─────────────────────────────────────────────────────────────────────┐
    │  Training Pipeline (Nightly 00:00-04:00 UTC)                       │
    │                                                                     │
    │  Phase 1: Resource Check (RAM/CPU guard)                           │
    │  Phase 2: Data Collection (TimescaleDB hypertables)                │
    │  Phase 3: Tier 2 Training (IsolationForest persistent)     ~5min   │
    │  Phase 4: Tier 3 Training (LSTM/GRU forecasting)           ~60min  │
    │  Phase 5: Tier 3 Training (LSTM Autoencoder anomaly)       ~30min  │
    │  Phase 6: Evaluation & Registry Update                     ~5min   │
    │  Phase 7: Old Model Cleanup                                ~1min   │
    │                                                                     │
    │  Total Budget: ≤4 hours (configurable via ML_TRAINING_MAX_HOURS)   │
    └─────────────────────────────────────────────────────────────────────┘

Data Sources:
    - analytics_user_daily_usage (hypertable) — per-user daily traffic
    - anomaly_events — historical anomalies for autoencoder
    - radacct — RADIUS session data

Resource Guards:
    - Min RAM: 1024 MB free (configurable)
    - Max CPU: 70% (configurable)
    - PyTorch threads limited to 2 (of 4 vCPU)
    - Training aborted if deadline exceeded

[OWASP A09] Full audit trail via analytics_training_jobs table.
"""

import math
import os
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
from structlog import get_logger

logger = get_logger("ai.ml.training")


def _sanitize_metrics(d: dict[str, Any]) -> dict[str, Any]:
    """Convert numpy types and non-finite floats for JSON/JSONB serialization."""
    out: dict[str, Any] = {}
    for k, raw_v in d.items():
        v: Any = raw_v.item() if isinstance(raw_v, np.floating | np.integer) else raw_v
        if isinstance(v, float) and (math.isinf(v) or math.isnan(v)):
            v = None
        out[k] = v
    return out


class ResourceGuard:
    """System resource monitor for safe ML training.

    Prevents training from consuming too much RAM/CPU,
    protecting the production backend service.
    """

    @staticmethod
    def get_available_ram_mb() -> float:
        """Get available RAM in MB (Linux-specific)."""
        try:
            with Path("/proc/meminfo").open() as f:
                for line in f:
                    if line.startswith("MemAvailable:"):
                        return int(line.split()[1]) / 1024  # kB → MB
        except OSError:
            logger.debug("resource_guard.meminfo_unavailable")
        # Fallback: use psutil if available
        try:
            import psutil

            return psutil.virtual_memory().available / 1_048_576
        except ImportError:
            return 2048.0  # Assume 2GB available

    @staticmethod
    def get_cpu_percent() -> float:
        """Get current CPU usage percent."""
        try:
            load_1min = os.getloadavg()[0]
            cpu_count = os.cpu_count() or 4
            return (load_1min / cpu_count) * 100
        except Exception:
            return 50.0

    @staticmethod
    def check_resources(
        min_ram_mb: int = 1024,
        max_cpu: float = 70.0,
    ) -> tuple[bool, str]:
        """Check if we have enough resources to train.

        Returns:
            (can_proceed, reason_message)

        """
        ram = ResourceGuard.get_available_ram_mb()
        cpu = ResourceGuard.get_cpu_percent()

        if ram < min_ram_mb:
            return (
                False,
                f"Insufficient RAM: {ram:.0f}MB available, need {min_ram_mb}MB",
            )
        if cpu > max_cpu:
            return False, f"CPU too busy: {cpu:.1f}% load, max {max_cpu}%"

        return True, f"Resources OK: {ram:.0f}MB RAM, {cpu:.1f}% CPU"

    _threads_set: bool = False

    @staticmethod
    def set_pytorch_threads(n_threads: int = 2) -> None:
        """Limit PyTorch CPU threads to avoid starving other services."""
        if ResourceGuard._threads_set:
            return
        try:
            import torch

            torch.set_num_threads(n_threads)
            torch.set_num_interop_threads(1)
            ResourceGuard._threads_set = True
            logger.info(
                "ai.ml.resource.threads_set",
                intra_op=n_threads,
                inter_op=1,
            )
        except (ImportError, RuntimeError):
            ResourceGuard._threads_set = True


class MLTrainingService:
    """[ENTERPRISE] ML Training Pipeline Service.

    Orchestrates the full nightly training cycle:
    1. Resource validation
    2. Data extraction from TimescaleDB
    3. Tier 2 model training (sklearn)
    4. Tier 3 model training (PyTorch LSTM/GRU)
    5. Model evaluation and registry update
    6. Cleanup
    """

    def __init__(self) -> None:
        from app.domains.ai.ml.persistence import model_persistence

        self.persistence = model_persistence
        self.resource_guard = ResourceGuard()
        self._training_active = False
        self._deadline: datetime | None = None

    def _check_deadline(self) -> bool:
        """Check if we've exceeded training time budget."""
        if self._deadline and datetime.now(UTC) > self._deadline:
            logger.warning("ai.ml.training.deadline_exceeded")
            return False
        return True

    @staticmethod
    def _anomaly_training_filter() -> tuple:
        """Return SQLAlchemy filter conditions that exclude resolved and
        false-positive AnomalyEvent records from training data.

        Req 12.1: exclude resolved events
        Req 12.2: exclude false-positive events
        Req 12.3: include non-resolved, non-false-positive events
        Req 14.2: false-positive label excludes from training
        """
        from app.domains.ai.models.ai_core_models import AnomalyEvent

        return (
            AnomalyEvent.is_resolved.is_(False),
            AnomalyEvent.is_false_positive.is_(False),
        )

    async def _record_model_metrics(
        self,
        session: Any,
        *,
        model_name: str,
        model_version: str,
        tier: int,
        training_metrics: dict[str, Any],
        training_job_id: Any = None,
    ) -> None:
        """Persist model evaluation metrics to model_metrics_history table.

        Called after each training phase to enable drift detection and
        historical performance visualization.
        """
        try:
            from app.domains.ai.models.ai_core_models import ModelMetricsHistory

            record = ModelMetricsHistory(
                model_name=model_name,
                model_version=model_version,
                tier=tier,
                # Tier 2 metrics (sklearn)
                f1_score=training_metrics.get("f1_score"),
                precision_score=training_metrics.get("precision"),
                recall_score=training_metrics.get("recall"),
                accuracy=training_metrics.get("accuracy"),
                auc_roc=training_metrics.get("auc_roc"),
                # Tier 3 metrics (PyTorch)
                loss_train=training_metrics.get("final_train_loss"),
                loss_val=training_metrics.get("best_val_loss")
                or training_metrics.get("best_loss"),
                mae=training_metrics.get("mae"),
                rmse=training_metrics.get("rmse"),
                # Context
                samples_used=training_metrics.get("training_samples"),
                training_secs=training_metrics.get("training_time_seconds"),
                epochs=training_metrics.get("total_epochs"),
                training_job_id=training_job_id,
            )
            session.add(record)
            await session.flush()
            logger.info(
                "ai.ml.metrics.recorded",
                model=model_name,
                version=model_version,
                tier=tier,
            )
        except Exception:
            logger.exception(
                "ai.ml.metrics.record_failed",
                model=model_name,
                note="Non-critical: training continues.",
            )

    # ==========================================================================
    # DATA COLLECTION
    # ==========================================================================

    async def _collect_traffic_data(
        self,
        session: Any,
        days: int = 90,
    ) -> np.ndarray | None:
        """Collect daily traffic data from analytics_user_daily_usage hypertable.

        Returns:
            numpy array (n_days, n_features) or None if insufficient data
            Features: [bytes_total, session_count, unique_users, day_of_week_sin, day_of_week_cos, is_holiday]

        """
        from sqlmodel import text

        try:
            cutoff = datetime.now(UTC) - timedelta(days=days)

            # Aggregate per-day across all users
            stmt = text("""
                SELECT
                    DATE(usage_date) as day,
                    SUM(total_upload_bytes + total_download_bytes) as bytes_total,
                    SUM(session_count) as session_count,
                    COUNT(DISTINCT username) as unique_users,
                    EXTRACT(DOW FROM usage_date) as day_of_week
                FROM analytics_user_daily_usage
                WHERE usage_date >= :cutoff
                  AND is_finalized = true
                GROUP BY DATE(usage_date), EXTRACT(DOW FROM usage_date)
                ORDER BY day ASC
            """)

            result = await session.execute(stmt, {"cutoff": cutoff})
            rows = result.fetchall()

            if len(rows) < 30:
                logger.warning(
                    "ai.ml.data.insufficient",
                    rows=len(rows),
                    min_required=30,
                )
                return None

            # Build feature matrix
            data = []
            for row in rows:
                day_of_week = float(row[4] if row[4] is not None else 0)
                data.append(
                    [
                        float(row[1] or 0),  # bytes_total
                        float(row[2] or 0),  # session_count
                        float(row[3] or 0),  # unique_users
                        np.sin(2 * np.pi * day_of_week / 7),  # day cyclical sin
                        np.cos(2 * np.pi * day_of_week / 7),  # day cyclical cos
                        1.0 if day_of_week in (0, 6) else 0.0,  # weekend flag
                    ],
                )

            logger.info("ai.ml.data.collected", rows=len(data), features=6)
            return np.array(data, dtype=np.float32)

        except Exception as e:
            logger.exception("ai.ml.data.collection_failed", error=str(e))
            return None

    async def _collect_anomaly_data(
        self,
        session: Any,
        days: int = 90,
    ) -> np.ndarray | None:
        """Collect anomaly event data for autoencoder training.

        Uses the same feature set as traffic data but per-hour
        to capture intra-day patterns.
        """
        from sqlmodel import text

        try:
            cutoff = datetime.now(UTC) - timedelta(days=days)

            # Hourly traffic aggregation for higher resolution
            stmt = text("""
                SELECT
                    DATE_TRUNC('hour', usage_date) as hour,
                    SUM(total_upload_bytes + total_download_bytes) as bytes_total,
                    SUM(session_count) as session_count,
                    COUNT(DISTINCT username) as unique_users,
                    EXTRACT(HOUR FROM usage_date) as hour_of_day,
                    EXTRACT(DOW FROM usage_date) as day_of_week
                FROM analytics_user_daily_usage
                WHERE usage_date >= :cutoff
                  AND is_finalized = true
                GROUP BY DATE_TRUNC('hour', usage_date),
                         EXTRACT(HOUR FROM usage_date),
                         EXTRACT(DOW FROM usage_date)
                ORDER BY hour ASC
            """)

            result = await session.execute(stmt, {"cutoff": cutoff})
            rows = result.fetchall()

            if len(rows) < 48:  # At least 2 days of hourly data
                logger.warning(
                    "ai.ml.anomaly_data.insufficient",
                    rows=len(rows),
                )
                return None

            data = []
            for row in rows:
                hour = float(row[4] if row[4] is not None else 0)
                dow = float(row[5] if row[5] is not None else 0)
                data.append(
                    [
                        float(row[1] or 0),  # bytes_total
                        float(row[2] or 0),  # session_count
                        float(row[3] or 0),  # unique_users
                        np.sin(2 * np.pi * hour / 24),  # hour cyclical
                        np.cos(2 * np.pi * hour / 24),
                        np.sin(2 * np.pi * dow / 7),  # day cyclical
                    ],
                )

            return np.array(data, dtype=np.float32)

        except Exception as e:
            logger.exception("ai.ml.anomaly_data.failed", error=str(e))
            return None

    async def _collect_device_metrics_data(
        self,
        session: Any,
        days: int = 90,
    ) -> np.ndarray | None:
        """Collect aggregated Zabbix device metrics from `DeviceMetrics` for ML feature enrichment.

        Uses time-series snapshots collected by `sync_zabbix_metrics_task` every 5 minutes.
        Aggregates to daily granularity for alignment with traffic data.

        Returns:
            numpy array (n_days, n_features) or None if insufficient data.
            Features: [cpu_avg, cpu_max, mem_avg, mem_max, bytes_in_daily, bytes_out_daily, day_of_week_sin, day_of_week_cos]

        """
        from sqlmodel import text

        try:
            cutoff = datetime.now(UTC) - timedelta(days=days)

            stmt = text("""
                SELECT
                    DATE(time AT TIME ZONE 'UTC') AS day,
                    AVG(cpu_percent)              AS cpu_avg,
                    MAX(cpu_percent)              AS cpu_max,
                    AVG(memory_percent)           AS mem_avg,
                    MAX(memory_percent)           AS mem_max,
                    SUM(bytes_in)                 AS bytes_in_daily,
                    SUM(bytes_out)                AS bytes_out_daily,
                    EXTRACT(DOW FROM time)        AS day_of_week
                FROM device_metrics
                WHERE time >= :cutoff
                  AND cpu_percent IS NOT NULL
                GROUP BY DATE(time AT TIME ZONE 'UTC'), EXTRACT(DOW FROM time)
                ORDER BY day ASC
            """)

            result = await session.execute(stmt, {"cutoff": cutoff})
            rows = result.fetchall()

            if len(rows) < 7:
                logger.warning(
                    "ai.ml.device_metrics.insufficient",
                    rows=len(rows),
                    min_required=7,
                )
                return None

            data = []
            for row in rows:
                dow = float(row[7] if row[7] is not None else 0)
                data.append(
                    [
                        float(row[1] or 0),  # cpu_avg
                        float(row[2] or 0),  # cpu_max
                        float(row[3] or 0),  # mem_avg
                        float(row[4] or 0),  # mem_max
                        float(row[5] or 0),  # bytes_in_daily
                        float(row[6] or 0),  # bytes_out_daily
                        np.sin(2 * np.pi * dow / 7),  # day cyclical sin
                        np.cos(2 * np.pi * dow / 7),  # day cyclical cos
                    ],
                )

            logger.info(
                "ai.ml.device_metrics.collected",
                rows=len(data),
                features=8,
                source="zabbix_device_metrics",
            )
            return np.array(data, dtype=np.float32)

        except Exception as e:
            logger.exception("ai.ml.device_metrics.collection_failed", error=str(e))
            return None

    # ==========================================================================
    # TIER 2: PERSISTENT ISOLATION FOREST
    # ==========================================================================

    async def train_isolation_forest(
        self,
        session: Any,
        job_id: int | None = None,
    ) -> dict[str, Any]:
        """Train and persist IsolationForest model.

        Upgrades from stateless (train-per-call) to persistent (retrain weekly).
        """
        from sklearn.ensemble import IsolationForest
        from sklearn.neighbors import LocalOutlierFactor

        from app.core.config import settings

        start_time = time.time()

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                status="running",
                progress_percent=10.0,
                started_at=datetime.now(UTC),
            )

        # Collect training data
        data = await self._collect_traffic_data(session, days=60)
        if data is None:
            msg = "Insufficient data for IsolationForest training"
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="failed",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                progress_percent=30.0,
            )

        # Train IsolationForest (persistent)
        n_estimators = settings.ML_IF_N_ESTIMATORS
        contamination = settings.ML_IF_CONTAMINATION

        if_model = IsolationForest(
            n_estimators=n_estimators,
            contamination=contamination,
            random_state=42,
            n_jobs=2,  # Limit CPU usage
        )
        if_model.fit(data)

        # Also train Local Outlier Factor for ensemble
        lof_model = LocalOutlierFactor(
            n_neighbors=min(20, len(data) - 1),
            contamination=contamination,
            novelty=True,
            n_jobs=2,
        )
        lof_model.fit(data)

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                progress_percent=60.0,
            )

        # Version based on date
        version = f"v{datetime.now(UTC).strftime('%Y%m%d')}"

        # Save models
        if_path = self.persistence.save_sklearn_model(
            if_model,
            "isolation_forest",
            version,
            subdirectory="anomaly",
        )
        lof_path = self.persistence.save_sklearn_model(
            lof_model,
            "local_outlier_factor",
            version,
            subdirectory="anomaly",
        )

        # Evaluate on training data
        if_scores = if_model.decision_function(data)
        if_predictions = if_model.predict(data)
        anomaly_ratio = (if_predictions == -1).sum() / len(if_predictions)

        metrics = {
            "training_samples": len(data),
            "anomaly_ratio": round(float(anomaly_ratio), 4),
            "mean_score": round(float(if_scores.mean()), 4),
            "std_score": round(float(if_scores.std()), 4),
            "training_time_seconds": round(time.time() - start_time, 2),
            "n_estimators": n_estimators,
            "contamination": contamination,
        }

        # Register in DB
        if_registry_id = await self.persistence.register_model(
            session,
            model_name=f"isolation_forest_{version}",
            model_type="anomaly",
            version=version,
            algorithm="IsolationForest",
            file_path=if_path,
            parameters={"n_estimators": n_estimators, "contamination": contamination},
            training_metadata=metrics,
            activate=True,
        )

        await self.persistence.register_model(
            session,
            model_name=f"local_outlier_factor_{version}",
            model_type="anomaly",
            version=version,
            algorithm="LocalOutlierFactor",
            file_path=lof_path,
            parameters={
                "n_neighbors": min(20, len(data) - 1),
                "contamination": contamination,
            },
            training_metadata=metrics,
            activate=True,
        )

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                status="completed",
                progress_percent=100.0,
                metrics=metrics,
                model_registry_id=if_registry_id,
                completed_at=datetime.now(UTC),
            )

        # Record metrics for drift tracking
        await self._record_model_metrics(
            session,
            model_name=f"isolation_forest_{version}",
            model_version=version,
            tier=2,
            training_metrics=metrics,
            training_job_id=job_id,
        )

        logger.info("ai.ml.tier2.training_complete", **metrics)
        return {"status": "success", "metrics": metrics}

    # ==========================================================================
    # TIER 3: LSTM TRAFFIC FORECASTING
    # ==========================================================================

    async def train_traffic_lstm(
        self,
        session: Any,
        job_id: int | None = None,
    ) -> dict[str, Any]:
        """Train LSTM model for traffic volume forecasting.

        Returns:
            Training result dict with metrics

        """
        from app.domains.ai.ml.networks import (
            FeatureScaler,
            TimeSeriesDataset,
            TrafficLSTM,
            is_torch_available,
        )

        if not is_torch_available():
            msg = "PyTorch not installed — LSTM training skipped"
            logger.warning(msg)
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="skipped",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        import torch
        from torch import nn

        from app.core.config import settings

        start_time = time.time()

        # Resource check
        can_train, reason = ResourceGuard.check_resources(
            min_ram_mb=settings.ML_TRAINING_MIN_RAM_MB,
            max_cpu=settings.ML_TRAINING_MAX_CPU_PERCENT,
        )
        if not can_train:
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="deferred",
                    error_message=reason,
                )
            return {"status": "deferred", "reason": reason}

        # Limit threads
        ResourceGuard.set_pytorch_threads(2)

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                status="running",
                progress_percent=5.0,
                started_at=datetime.now(UTC),
            )

        # Collect data
        data = await self._collect_traffic_data(session, days=90)
        if data is None or len(data) < settings.ML_LSTM_SEQUENCE_LENGTH + 7:
            msg = f"Insufficient data: {len(data) if data is not None else 0} days"
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="failed",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                progress_percent=15.0,
            )

        # Feature scaling
        scaler = FeatureScaler()
        scaler.fit(data)
        scaled_data = scaler.transform(data)

        # Train/validation split (80/20)
        split_idx = int(len(scaled_data) * 0.8)
        train_data = scaled_data[:split_idx]
        val_data = scaled_data[split_idx:]

        # Create datasets
        seq_len = settings.ML_LSTM_SEQUENCE_LENGTH
        horizon = 7  # Predict 7 days ahead
        n_features = data.shape[1]

        train_dataset = TimeSeriesDataset(
            train_data,
            sequence_length=seq_len,
            forecast_horizon=horizon,
            mode="forecast",
        )
        val_dataset = TimeSeriesDataset(
            val_data,
            sequence_length=seq_len,
            forecast_horizon=horizon,
            mode="forecast",
        )

        if len(train_dataset) < 10:
            msg = f"Not enough training sequences: {len(train_dataset)}"
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="failed",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        # Initialize model
        model = TrafficLSTM(
            n_features=n_features,
            hidden_size=settings.ML_LSTM_HIDDEN_SIZE,
            num_layers=settings.ML_LSTM_NUM_LAYERS,
            dropout=settings.ML_LSTM_DROPOUT,
            forecast_horizon=horizon,
        )

        optimizer = torch.optim.Adam(
            model.parameters(),
            lr=settings.ML_LSTM_LEARNING_RATE,
            weight_decay=1e-5,
        )
        criterion = nn.MSELoss()
        scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
            optimizer,
            patience=5,
            factor=0.5,
            min_lr=1e-6,
        )

        # Training loop with early stopping
        best_val_loss = float("inf")
        patience_counter = 0
        best_state = None
        batch_size = settings.ML_LSTM_BATCH_SIZE
        max_epochs = settings.ML_LSTM_EPOCHS
        patience = settings.ML_LSTM_PATIENCE

        training_history = {"train_loss": [], "val_loss": [], "lr": []}

        for epoch in range(max_epochs):
            # Check deadline
            if not self._check_deadline():
                logger.warning("ai.ml.lstm.deadline_abort", epoch=epoch)
                break

            # Resource check every 10 epochs
            if epoch % 10 == 0 and epoch > 0:
                can_continue, reason = ResourceGuard.check_resources(
                    min_ram_mb=512,  # Lower threshold during training
                    max_cpu=90.0,
                )
                if not can_continue:
                    logger.warning(
                        "ai.ml.lstm.resource_abort",
                        epoch=epoch,
                        reason=reason,
                    )
                    break

            # --- Training ---
            model.train()
            train_losses = []
            for batch_x, batch_y in train_dataset.iter_batches(
                batch_size,
                shuffle=True,
            ):
                x = torch.from_numpy(batch_x)
                y = torch.from_numpy(batch_y)

                optimizer.zero_grad()
                output = model(x)
                loss = criterion(output, y)
                loss.backward()

                # Gradient clipping for stability
                torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)

                optimizer.step()
                train_losses.append(loss.item())

            avg_train_loss = np.mean(train_losses)

            # --- Validation ---
            model.eval()
            val_losses = []
            with torch.no_grad():
                for batch_x, batch_y in val_dataset.iter_batches(
                    batch_size,
                    shuffle=False,
                ):
                    x = torch.from_numpy(batch_x)
                    y = torch.from_numpy(batch_y)
                    output = model(x)
                    val_loss = criterion(output, y)
                    val_losses.append(val_loss.item())

            avg_val_loss = np.mean(val_losses) if val_losses else float("inf")

            # LR scheduler
            scheduler.step(avg_val_loss)
            current_lr = optimizer.param_groups[0]["lr"]

            training_history["train_loss"].append(float(avg_train_loss))
            training_history["val_loss"].append(float(avg_val_loss))
            training_history["lr"].append(float(current_lr))

            # Early stopping
            if avg_val_loss < best_val_loss:
                best_val_loss = avg_val_loss
                patience_counter = 0
                best_state = {k: v.clone() for k, v in model.state_dict().items()}
            else:
                patience_counter += 1

            if epoch % 10 == 0:
                logger.info(
                    "ai.ml.lstm.epoch",
                    epoch=epoch,
                    train_loss=round(avg_train_loss, 6),
                    val_loss=round(avg_val_loss, 6),
                    lr=current_lr,
                    patience=f"{patience_counter}/{patience}",
                )

            if job_id and epoch % 5 == 0:
                progress = 15.0 + (epoch / max_epochs) * 70.0
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    progress_percent=min(progress, 85.0),
                    metrics=_sanitize_metrics(
                        {
                            "epoch": epoch,
                            "train_loss": round(avg_train_loss, 6),
                            "val_loss": round(avg_val_loss, 6),
                        },
                    ),
                )

            if patience_counter >= patience:
                logger.info("ai.ml.lstm.early_stopping", epoch=epoch)
                break

        # Restore best weights
        if best_state:
            model.load_state_dict(best_state)

        model.eval()

        # Save model
        version = f"v{datetime.now(UTC).strftime('%Y%m%d')}"
        model_metadata = {
            "n_features": n_features,
            "hidden_size": settings.ML_LSTM_HIDDEN_SIZE,
            "num_layers": settings.ML_LSTM_NUM_LAYERS,
            "dropout": settings.ML_LSTM_DROPOUT,
            "forecast_horizon": horizon,
            "sequence_length": seq_len,
            "scaler": scaler.to_dict(),
        }

        model_path = self.persistence.save_pytorch_model(
            model,
            "traffic_lstm",
            version,
            metadata=model_metadata,
            subdirectory="forecast",
        )

        # [NEW] Export to ONNX for optimized inference
        try:
            import torch

            dummy_input = torch.randn(1, seq_len, n_features)
            self.persistence.save_onnx_model(
                model,
                "traffic_lstm",
                version,
                dummy_input=dummy_input,
                subdirectory="forecast",
            )
        except Exception as e:
            logger.warning(
                "ai.ml.onnx.export_failed",
                model="traffic_lstm",
                error=str(e),
            )

        # Save scaler separately for easy loading
        self.persistence.save_scaler(
            scaler.to_dict(),
            "traffic_lstm",
            version,
            subdirectory="forecast",
        )

        training_time = time.time() - start_time
        metrics = {
            "training_samples": len(data),
            "train_sequences": len(train_dataset),
            "val_sequences": len(val_dataset),
            "best_val_loss": round(float(best_val_loss), 6),
            "final_train_loss": round(float(training_history["train_loss"][-1]), 6)
            if training_history["train_loss"]
            else None,
            "total_epochs": len(training_history["train_loss"]),
            "training_time_seconds": round(training_time, 2),
            "model_params": sum(p.numel() for p in model.parameters()),
        }

        # Register in DB
        registry_id = await self.persistence.register_model(
            session,
            model_name=f"traffic_lstm_{version}",
            model_type="forecast",
            version=version,
            algorithm="LSTM",
            file_path=model_path,
            parameters=model_metadata,
            training_metadata=metrics,
            activate=True,
        )

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                status="completed",
                progress_percent=100.0,
                metrics=metrics,
                model_registry_id=registry_id,
                completed_at=datetime.now(UTC),
            )

        # Record metrics for drift tracking
        await self._record_model_metrics(
            session,
            model_name=f"traffic_lstm_{version}",
            model_version=version,
            tier=3,
            training_metrics=metrics,
            training_job_id=job_id,
        )

        logger.info("ai.ml.lstm.training_complete", **metrics)
        return {"status": "success", "metrics": metrics}

    # ==========================================================================
    # TIER 3: LSTM AUTOENCODER FOR ANOMALY DETECTION
    # ==========================================================================

    async def train_anomaly_autoencoder(
        self,
        session: Any,
        job_id: int | None = None,
    ) -> dict[str, Any]:
        """Train LSTM Autoencoder for anomaly detection.

        Learns to reconstruct normal traffic patterns.
        High reconstruction error → anomaly detected.
        """
        from app.domains.ai.ml.networks import (
            AnomalyAutoencoder,
            FeatureScaler,
            TimeSeriesDataset,
            is_torch_available,
        )

        if not is_torch_available():
            msg = "PyTorch not available — autoencoder training skipped"
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="skipped",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        import torch
        from torch import nn

        start_time = time.time()
        ResourceGuard.set_pytorch_threads(2)

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                status="running",
                progress_percent=5.0,
                started_at=datetime.now(UTC),
            )

        # Collect data
        data = await self._collect_traffic_data(session, days=60)
        if data is None or len(data) < 30:
            msg = f"Insufficient data for autoencoder: {len(data) if data is not None else 0}"
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="failed",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        # Scale data
        scaler = FeatureScaler()
        scaler.fit(data)
        scaled_data = scaler.transform(data)

        n_features = data.shape[1]
        seq_len = min(14, len(data) // 3)  # Shorter sequences for autoencoder

        dataset = TimeSeriesDataset(
            scaled_data,
            sequence_length=seq_len,
            mode="autoencoder",
        )

        if len(dataset) < 5:
            msg = "Not enough autoencoder sequences"
            if job_id:
                await self.persistence.update_training_job(
                    session,
                    job_id,
                    status="failed",
                    error_message=msg,
                )
            return {"status": "skipped", "reason": msg}

        model = AnomalyAutoencoder(
            n_features=n_features,
            hidden_size=32,
            num_layers=1,
            dropout=0.1,
        )

        optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
        criterion = nn.MSELoss()

        best_loss = float("inf")
        best_state = None

        for epoch in range(30):  # Lighter training for autoencoder
            if not self._check_deadline():
                break

            model.train()
            epoch_losses = []

            for batch_x, batch_y in dataset.iter_batches(batch_size=16, shuffle=True):
                x = torch.from_numpy(batch_x)
                y = torch.from_numpy(batch_y)

                optimizer.zero_grad()
                reconstruction = model(x)
                loss = criterion(reconstruction, y)
                loss.backward()
                torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
                optimizer.step()
                epoch_losses.append(loss.item())

            avg_loss = np.mean(epoch_losses)
            if avg_loss < best_loss:
                best_loss = avg_loss
                best_state = {k: v.clone() for k, v in model.state_dict().items()}

            if epoch % 10 == 0:
                logger.info(
                    "ai.ml.autoencoder.epoch",
                    epoch=epoch,
                    loss=round(avg_loss, 6),
                )

        if best_state:
            model.load_state_dict(best_state)
        model.eval()

        # Compute anomaly threshold from training data (95th percentile of reconstruction error)
        all_scores = []
        with torch.no_grad():
            for batch_x, _ in dataset.iter_batches(batch_size=32, shuffle=False):
                x = torch.from_numpy(batch_x)
                scores = model.anomaly_score(x)
                all_scores.extend(scores.numpy().tolist())

        threshold = float(np.percentile(all_scores, 95))

        # Save
        version = f"v{datetime.now(UTC).strftime('%Y%m%d')}"
        model_metadata = {
            "n_features": n_features,
            "hidden_size": 32,
            "num_layers": 1,
            "sequence_length": seq_len,
            "anomaly_threshold": threshold,
            "scaler": scaler.to_dict(),
        }

        model_path = self.persistence.save_pytorch_model(
            model,
            "anomaly_autoencoder",
            version,
            metadata=model_metadata,
            subdirectory="anomaly",
        )

        # [NEW] Export to ONNX for optimized inference
        try:
            import torch

            dummy_input = torch.randn(1, seq_len, n_features)
            self.persistence.save_onnx_model(
                model,
                "anomaly_autoencoder",
                version,
                dummy_input=dummy_input,
                subdirectory="anomaly",
            )
        except Exception as e:
            logger.warning(
                "ai.ml.onnx.export_failed",
                model="anomaly_autoencoder",
                error=str(e),
            )

        self.persistence.save_scaler(
            scaler.to_dict(),
            "anomaly_autoencoder",
            version,
            subdirectory="anomaly",
        )

        training_time = time.time() - start_time
        metrics = {
            "training_samples": len(data),
            "sequences": len(dataset),
            "best_loss": round(float(best_loss), 6),
            "anomaly_threshold": round(threshold, 6),
            "training_time_seconds": round(training_time, 2),
        }

        registry_id = await self.persistence.register_model(
            session,
            model_name=f"anomaly_autoencoder_{version}",
            model_type="anomaly",
            version=version,
            algorithm="LSTM_Autoencoder",
            file_path=model_path,
            parameters=model_metadata,
            training_metadata=metrics,
            activate=True,
        )

        if job_id:
            await self.persistence.update_training_job(
                session,
                job_id,
                status="completed",
                progress_percent=100.0,
                metrics=metrics,
                model_registry_id=registry_id,
                completed_at=datetime.now(UTC),
            )

        # Record metrics for drift tracking
        await self._record_model_metrics(
            session,
            model_name=f"anomaly_autoencoder_{version}",
            model_version=version,
            tier=3,
            training_metrics=metrics,
            training_job_id=job_id,
        )

        logger.info("ai.ml.autoencoder.training_complete", **metrics)
        return {"status": "success", "metrics": metrics}

    # ==========================================================================
    # FULL TRAINING PIPELINE
    # ==========================================================================

    async def run_full_training_pipeline(
        self,
        max_hours: int = 4,
    ) -> dict[str, Any]:
        """Execute the complete nightly training pipeline.

        Phases:
            1. Resource check
            2. Tier 2: IsolationForest + LOF (persistent)
            3. Tier 3: LSTM Traffic Forecasting
            4. Tier 3: LSTM Anomaly Autoencoder
            5. Cleanup old models

        Returns:
            Pipeline result summary

        """
        from app.core.config import settings
        from app.db.session import session_scope

        pipeline_start = time.time()
        self._deadline = datetime.now(UTC) + timedelta(hours=max_hours)
        self._training_active = True

        results: dict[str, Any] = {
            "started_at": datetime.now(UTC).isoformat(),
            "phases": {},
        }

        logger.info(
            "ai.ml.pipeline.start",
            max_hours=max_hours,
            deadline=self._deadline.isoformat(),
        )

        try:
            # Phase 1: Resource Check
            can_train, reason = ResourceGuard.check_resources(
                min_ram_mb=settings.ML_TRAINING_MIN_RAM_MB,
                max_cpu=settings.ML_TRAINING_MAX_CPU_PERCENT,
            )
            results["phases"]["resource_check"] = {
                "can_proceed": can_train,
                "message": reason,
            }

            if not can_train:
                results["status"] = "deferred"
                results["reason"] = reason
                logger.warning("ai.ml.pipeline.deferred", reason=reason)
                return results

            async with session_scope() as session:
                # Phase 2: Tier 2 — IsolationForest + LOF
                if self._check_deadline():
                    logger.info(
                        "ai.ml.pipeline.phase2.start",
                        phase="IsolationForest+LOF",
                    )
                    tier2_job_id = await self.persistence.create_training_job(
                        session,
                        job_name="nightly_tier2_anomaly",
                        model_type="anomaly",
                        algorithm="IsolationForest+LOF",
                        parameters={
                            "n_estimators": settings.ML_IF_N_ESTIMATORS,
                            "contamination": settings.ML_IF_CONTAMINATION,
                        },
                    )
                    await session.commit()

                    tier2_result = await self.train_isolation_forest(
                        session,
                        tier2_job_id,
                    )
                    results["phases"]["tier2_anomaly"] = tier2_result
                    await session.commit()

                # Phase 3: Tier 3 — LSTM Traffic Forecasting
                if self._check_deadline():
                    logger.info("ai.ml.pipeline.phase3.start", phase="LSTM_Forecast")
                    tier3_forecast_job_id = await self.persistence.create_training_job(
                        session,
                        job_name="nightly_tier3_forecast",
                        model_type="forecast",
                        algorithm="LSTM",
                        parameters={
                            "hidden_size": settings.ML_LSTM_HIDDEN_SIZE,
                            "num_layers": settings.ML_LSTM_NUM_LAYERS,
                            "sequence_length": settings.ML_LSTM_SEQUENCE_LENGTH,
                        },
                    )
                    await session.commit()

                    tier3_forecast_result = await self.train_traffic_lstm(
                        session,
                        tier3_forecast_job_id,
                    )
                    results["phases"]["tier3_forecast"] = tier3_forecast_result
                    await session.commit()

                # Phase 4: Tier 3 — LSTM Autoencoder Anomaly
                if self._check_deadline():
                    logger.info("ai.ml.pipeline.phase4.start", phase="LSTM_Autoencoder")
                    tier3_anomaly_job_id = await self.persistence.create_training_job(
                        session,
                        job_name="nightly_tier3_anomaly_ae",
                        model_type="anomaly",
                        algorithm="LSTM_Autoencoder",
                    )
                    await session.commit()

                    tier3_anomaly_result = await self.train_anomaly_autoencoder(
                        session,
                        tier3_anomaly_job_id,
                    )
                    results["phases"]["tier3_anomaly_autoencoder"] = (
                        tier3_anomaly_result
                    )
                    await session.commit()

                # Phase 5: Cleanup old models
                if self._check_deadline():
                    removed = self.persistence.cleanup_old_models(
                        retention_days=settings.ML_MODEL_RETENTION_DAYS,
                    )
                    results["phases"]["cleanup"] = {"files_removed": removed}

            # Summary
            pipeline_time = time.time() - pipeline_start
            results["status"] = "success"
            results["completed_at"] = datetime.now(UTC).isoformat()
            results["total_time_seconds"] = round(pipeline_time, 2)
            results["total_time_human"] = f"{pipeline_time / 60:.1f} minutes"

            logger.info(
                "ai.ml.pipeline.complete",
                time_seconds=round(pipeline_time, 2),
                phases=len(results["phases"]),
            )

        except Exception as e:
            results["status"] = "error"
            results["error"] = str(e)
            logger.exception("ai.ml.pipeline.failed", error=str(e))

        finally:
            self._training_active = False
            self._deadline = None

        return results

    @property
    def is_training(self) -> bool:
        """Check if training is currently active."""
        return self._training_active


# Singleton
ml_training_service = MLTrainingService()
