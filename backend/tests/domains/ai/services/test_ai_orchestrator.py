from unittest import mock

import pytest
from app.domains.ai.schemas import SecurityEarlyWarning
from app.domains.ai.services.orchestrator import AIOrchestrator, AISystemStatus


@pytest.fixture
def orchestrator():
    return AIOrchestrator()


@pytest.mark.asyncio
async def test_get_system_status_rust_healthy(orchestrator):
    """Test system status when Rust engine is reachable."""
    with mock.patch("httpx.AsyncClient") as mock_client:
        mock_resp = mock.Mock()
        mock_resp.status_code = 200
        mock_client.return_value.__aenter__.return_value.get.return_value = mock_resp

        # Mock other services
        with (
            mock.patch(
                "app.domains.ai.services.orchestrator.ai_anomaly_service.analyze_security_posture",
            ) as mock_sec,
            mock.patch(
                "app.domains.ai.services.orchestrator.recommendation_engine.get_recommendations",
            ) as mock_recs,
        ):
            mock_sec.return_value = mock.Mock(risk_score=50, anomalies=[])
            mock_recs.return_value = []

            status = await orchestrator.get_system_status()

            assert status.rust_engine_connected is True
            assert status.is_healthy is True


@pytest.mark.asyncio
async def test_get_system_status_rust_down(orchestrator):
    """Test system status when Rust engine is unreachable."""
    with mock.patch("httpx.AsyncClient") as mock_client:
        mock_client.return_value.__aenter__.return_value.get.side_effect = Exception(
            "Connection refused",
        )

        # Mock other services to avoid cascade failure
        with (
            mock.patch(
                "app.domains.ai.services.orchestrator.ai_anomaly_service.analyze_security_posture",
            ) as mock_sec,
            mock.patch(
                "app.domains.ai.services.orchestrator.recommendation_engine.get_recommendations",
            ) as mock_recs,
        ):
            mock_sec.return_value = mock.Mock(risk_score=0, anomalies=[])
            mock_recs.return_value = []

            status = await orchestrator.get_system_status()

            assert status.rust_engine_connected is False
            # System remains "healthy" because python engine is fallback
            assert status.is_healthy is True


@pytest.mark.asyncio
async def test_run_full_analysis_cache_hit(orchestrator):
    """Test that full analysis returns cached result if available."""
    with (
        mock.patch("app.core.cache.cache.get", new_callable=mock.AsyncMock) as mock_get,
        mock.patch.object(orchestrator, "_deserialize_report") as mock_deserialize,
    ):
        mock_get.return_value = {"cached": "data"}
        mock_deserialize.return_value = "deserialized_report"

        result = await orchestrator.run_full_analysis()

        assert result == "deserialized_report"
        mock_get.assert_called_with("ai:full_analysis")


@pytest.mark.asyncio
async def test_run_full_analysis_execution(orchestrator):
    """Test full analysis execution flow (no cache)."""
    with (
        mock.patch("app.core.cache.cache.get", new_callable=mock.AsyncMock) as mock_get,
        mock.patch("app.core.cache.cache.set", new_callable=mock.AsyncMock) as mock_set,
        mock.patch("app.domains.ai.services.orchestrator.ai_limiter"),
        mock.patch.object(orchestrator, "_safe_security_analysis") as mock_sec,
        mock.patch.object(orchestrator, "_safe_forecast_analysis") as mock_forecast,
        mock.patch.object(orchestrator, "_safe_correlation_analysis") as mock_corr,
        mock.patch(
            "app.domains.ai.services.orchestrator.recommendation_engine.generate_recommendations",
            new_callable=mock.AsyncMock,
        ) as mock_recs,
        mock.patch.object(orchestrator, "get_system_status") as mock_status,
    ):
        mock_get.return_value = None

        # Setup mocks
        mock_sec.return_value = SecurityEarlyWarning(
            anomalies=[],
            risk_score=20,
            active_threats=0,
        )
        mock_forecast.return_value = []
        mock_corr.return_value = (95.0, [])
        mock_recs.return_value = []
        mock_status.return_value = AISystemStatus(
            is_healthy=True,
            anomaly_detection_active=True,
            forecasting_active=True,
            recommendation_active=True,
            correlation_active=True,
            rust_engine_connected=True,
            last_analysis=None,
            active_anomalies=0,
            pending_recommendations=0,
            risk_score=20,
        )

        report = await orchestrator.run_full_analysis()

        assert report is not None
        assert report.network_health_score == 95.0
        assert report.risk_level == "low"
        mock_set.assert_called_once()  # Should cache result


@pytest.mark.asyncio
async def test_calculate_risk_level(orchestrator):
    """Test risk level calculation logic."""
    # Critical: > 80
    assert orchestrator._calculate_risk_level(100, 0, 10) == "critical"
    # High: > 60
    assert orchestrator._calculate_risk_level(80, 50, 5) == "high"
    # Low
    assert orchestrator._calculate_risk_level(10, 100, 0) == "low"
