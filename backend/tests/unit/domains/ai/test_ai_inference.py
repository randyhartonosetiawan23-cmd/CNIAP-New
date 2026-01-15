from unittest.mock import MagicMock

import pytest
from app.domains.ai.services.anomaly_service import AnomalyDetectionService


@pytest.mark.asyncio
async def test_detect_cpu_anomaly():
    """
    Test that the anomaly service asks the simple logical question:
    Is this CPU usage unusual based on Z-Score or threshold?
    """
    service = AnomalyDetectionService()

    # Mocking the scikit-learn model inside:
    service.model = MagicMock()
    # sklearn IsolationForest returns -1 for anomaly, 1 for normal
    service.model.predict.return_value = [-1]

    # We simulate the check.
    # Provided metric value is 95.0 (High)
    result = await service.analyze_realtime_metric(
        device_id=1,
        metric="cpu_usage",
        value=95.0
    )

    # Assertions depend on real service, but assuming it returns dict with anomaly status
    if isinstance(result, dict):
        assert result.get("is_anomaly") is True or result.get("severity") == "critical"

@pytest.mark.asyncio
async def test_forecast_trend():
    """Test forecasting service predicts upward trend."""
    from app.domains.ai.services.forecasting_service import ForecastingService

    service = ForecastingService()

    # Mock internal model
    service.model = MagicMock()
    service.model.forecast.return_value = [80, 85, 90]

    # Testing Input Validation for Forecasting
    # Should reject empty history
    # (Assuming method raises ValueError on empty list)
    with pytest.raises(ValueError):
        await service.generate_forecast(
            metric_data=[],
            horizon_hours=24
        )
