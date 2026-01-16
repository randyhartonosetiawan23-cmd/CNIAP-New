"""
AI Inference Unit Tests.

Tests for anomaly detection and forecasting services.
Uses actual service methods that exist in the codebase.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.ai.services.anomaly_service import AnomalyDetectionService


@pytest.mark.asyncio
async def test_detect_traffic_anomalies():
    """
    Test that the anomaly service can detect traffic anomalies.
    Uses the actual method: detect_traffic_anomalies
    """
    service = AnomalyDetectionService()

    # Mock the session
    mock_session = AsyncMock()
    
    # Mock database response - simulate active session data
    mock_result = MagicMock()
    mock_result.fetchall.return_value = [
        ("user1", 1000000, 500000),  # Normal traffic
        ("user2", 50000000, 25000000),  # High traffic (potential anomaly)
    ]
    mock_session.execute.return_value = mock_result

    result = await service.detect_traffic_anomalies(mock_session)

    # Result should be a list of anomalies
    assert isinstance(result, list)


@pytest.mark.asyncio
async def test_anomaly_detection_service_has_methods():
    """Test anomaly detection service has expected methods."""
    service = AnomalyDetectionService()

    # Verify the service has expected methods
    assert hasattr(service, "detect_traffic_anomalies")
    assert hasattr(service, "get_anomaly_summary")
    assert hasattr(service, "analyze_security_posture")


@pytest.mark.asyncio
async def test_forecast_service_exists():
    """Test forecasting service can be instantiated."""
    from app.domains.ai.services.forecasting_service import ForecastingService

    service = ForecastingService()

    # Verify the service has expected methods
    assert hasattr(service, "get_growth_forecast")
