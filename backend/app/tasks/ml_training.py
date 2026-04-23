"""
ML Training Scheduler Task.

[PERF] Nightly ML model training via TaskIQ scheduler.

Schedule: 00:00 UTC daily (configurable via ML_TRAINING_CRON)
Duration: Up to 4 hours (configurable via ML_TRAINING_MAX_HOURS)
Guard: Resource-aware (skips if RAM/CPU insufficient)

Training Phases (sequential):
    1. IsolationForest + LOF (Tier 2) — ~5 min
    2. LSTM Traffic Forecast (Tier 3)  — ~60 min
    3. LSTM Anomaly Autoencoder (Tier 3) — ~30 min
    4. Model cleanup — ~1 min

[AUDIT] All training jobs logged in analytics_training_jobs table.
[OWASP A09] Execution tracked for compliance reporting.
"""

from structlog import get_logger

from app.core.taskiq_broker import broker

logger = get_logger("tasks.ml_training")


@broker.task(
    schedule=[{"cron": "0 0 * * *"}],  # Midnight UTC daily
    task_name="ml_nightly_training",
    max_retries=1,  # Only 1 retry (training is expensive)
    retry_delay=1800.0,  # 30 min delay before retry
    priority=3,  # Lower priority than real-time tasks
)
async def task_ml_nightly_training() -> dict:
    """
    [ENTERPRISE] Nightly ML Training Pipeline.

    Trains all ML models (Tier 2 + Tier 3) during off-peak hours.
    Resource-guarded: Will defer if system is under load.

    Returns:
        Training pipeline result summary
    """
    from app.core.config import settings

    if not settings.ML_TRAINING_ENABLED:
        logger.info("tasks.ml_training.disabled")
        return {"status": "disabled", "reason": "ML_TRAINING_ENABLED=false"}

    logger.info(
        "tasks.ml_training.start",
        max_hours=settings.ML_TRAINING_MAX_HOURS,
        min_ram_mb=settings.ML_TRAINING_MIN_RAM_MB,
    )

    try:
        from app.domains.ai.ml.training_service import ml_training_service

        result = await ml_training_service.run_full_training_pipeline(
            max_hours=settings.ML_TRAINING_MAX_HOURS,
        )

        logger.info(
            "tasks.ml_training.complete",
            status=result.get("status"),
            total_time=result.get("total_time_human"),
        )
        return result

    except Exception as e:
        logger.exception("tasks.ml_training.failed", error=str(e))
        return {"status": "error", "error": str(e)}


@broker.task(
    task_name="ml_train_single_model",
    max_retries=1,
    priority=4,
)
async def task_ml_train_single(model_type: str = "isolation_forest") -> dict:
    """
    [ON-DEMAND] Train a specific ML model.

    Callable from admin API for manual retraining.

    Args:
        model_type: One of "isolation_forest", "traffic_lstm", "anomaly_autoencoder"
    """
    from app.db.session import session_scope
    from app.domains.ai.ml.training_service import ml_training_service

    logger.info("tasks.ml_train_single.start", model_type=model_type)

    try:
        async with session_scope() as session:
            if model_type == "isolation_forest":
                result = await ml_training_service.train_isolation_forest(session)
            elif model_type == "traffic_lstm":
                result = await ml_training_service.train_traffic_lstm(session)
            elif model_type == "anomaly_autoencoder":
                result = await ml_training_service.train_anomaly_autoencoder(session)
            else:
                return {
                    "status": "error",
                    "reason": f"Unknown model_type: {model_type}",
                }

            await session.commit()

        logger.info(
            "tasks.ml_train_single.complete",
            model_type=model_type,
            status=result.get("status"),
        )
        return result

    except Exception as e:
        logger.exception("tasks.ml_train_single.failed", error=str(e))
        return {"status": "error", "error": str(e)}
