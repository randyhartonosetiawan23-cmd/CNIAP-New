# ==============================================================================
# Tests: Analytics Domain Models - CNIAP Enterprise v0.9
# ==============================================================================

from datetime import UTC, datetime
from typing import TYPE_CHECKING

import pytest
from app.domains.analytics.models.analytics_meta_model import (
    AnalyticsModelRegistry,
    AnalyticsTrainingJob,
    ModelType,
)
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class TestAnalyticsModelRegistry:
    """Test suite for Analytics Model metadata and configuration."""

    @pytest.mark.asyncio
    async def test_create_model_registry_success(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test: Successfully register an ML model in the registry."""
        registry = AnalyticsModelRegistry(
            model_name="user_anomaly_v1.0",
            model_type=ModelType.ANOMALY,
            version="v1.0.0",
            algorithm="IsolationForest",
            parameters={"n_estimators": 100, "contamination": "auto"},
            training_metadata={"rows": 50000, "accuracy": 0.95},
            is_active=True,
            trained_at=datetime.now(UTC),
        )
        db_session.add(registry)
        await db_session.commit()
        await db_session.refresh(registry)

        assert registry.id is not None
        assert registry.model_name == "user_anomaly_v1.0"
        assert registry.model_type == ModelType.ANOMALY
        assert registry.is_active is True
        assert registry.parameters["n_estimators"] == 100

    @pytest.mark.asyncio
    async def test_unique_model_name_constraint(self, db_session: AsyncSession) -> None:
        """Test: Enforce unique model_name constraint in registry."""
        reg1 = AnalyticsModelRegistry(
            model_name="unique_model_name",
            model_type=ModelType.CLUSTERING,
            version="v1.0.0",
            algorithm="KMeans",
            trained_at=datetime.now(UTC),
        )
        reg2 = AnalyticsModelRegistry(
            model_name="unique_model_name",  # Duplicate
            model_type=ModelType.CLUSTERING,
            version="v1.0.1",
            algorithm="KMeans",
            trained_at=datetime.now(UTC),
        )
        db_session.add(reg1)
        await db_session.commit()

        db_session.add(reg2)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()


class TestAnalyticsTrainingJob:
    """Test suite for Analytics Training Job tracking."""

    @pytest.mark.asyncio
    async def test_create_training_job_success(self, db_session: AsyncSession) -> None:
        """Test: Track an ongoing or completed ML training job."""
        job = AnalyticsTrainingJob(
            job_name="Weekly Anomaly Retrain",
            model_type=ModelType.ANOMALY,
            algorithm="IsolationForest",
            status="completed",
            progress_percent=100.0,
            parameters={"learning_rate": 0.01},
            metrics={"loss": 0.05, "val_accuracy": 0.96},
        )
        db_session.add(job)
        await db_session.commit()
        await db_session.refresh(job)

        assert job.id is not None
        assert job.job_name == "Weekly Anomaly Retrain"
        assert job.status == "completed"
        assert job.progress_percent == 100.0
        assert job.metrics["val_accuracy"] == 0.96
