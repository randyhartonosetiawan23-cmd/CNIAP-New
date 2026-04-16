from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]  # Grant all permissions
    mock_role._sa_instance_state = MagicMock()

    user = AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_ai_services(monkeypatch):
    """Mock all AI services."""

    # 1. Orchestrator
    mock_orch = MagicMock()
    mock_orch.get_quick_status = AsyncMock(
        return_value={
            "ai_active": True,
            "rust_connected": True,
            "active_anomalies": 0,
            "pending_actions": 0,
            "risk_score": 10,
        },
    )
    mock_orch.run_full_analysis = AsyncMock()
    mock_orch.run_full_analysis.return_value.to_dict.return_value = {
        "status": "complete",
        "risk_level": "low",
    }
    mock_anomaly = MagicMock()
    # SecurityEarlyWarning
    mock_warning = MagicMock()
    mock_warning.risk_score = 60
    mock_warning.active_threats = 2

    from app.domains.ai.schemas import AnomalySeverity

    mock_event = MagicMock()
    mock_event.id = "1"
    mock_event.type = "port_scan"
    # Use real Enum to satisfy Pydantic AND code usage (.value)
    mock_event.severity = AnomalySeverity.CRITICAL
    mock_event.description = "Scan"
    mock_event.affected_entity = "192.168.1.1"
    mock_event.confidence_score = 0.9
    mock_event.action_required = True
    mock_event.narrative_report = "Analysis details..."
    mock_event.timestamp = datetime.now()

    mock_warning.anomalies = [mock_event]
    mock_anomaly.analyze_security_posture = AsyncMock(return_value=mock_warning)

    # Fix Full Analysis Mock
    # Create a distinct mock object for the report
    mock_report = MagicMock()
    mock_report.to_dict.return_value = {"status": "complete", "risk_level": "low"}
    # Ensure run_full_analysis returns this report
    mock_orch.run_full_analysis = AsyncMock(return_value=mock_report)
    mock_forecast = MagicMock()
    # Metric with growth > 10%
    mock_metric = MagicMock()
    mock_metric.metric_name = "CPU"
    mock_metric.is_growth = True
    mock_metric.trend_percentage = 15.0
    mock_metric.current_value = 50.0
    mock_metric.predicted_value = 60.0
    mock_metric.to_dict.return_value = {"metric_name": "CPU"}
    mock_metric.model_dump.return_value = {"metric_name": "CPU"}

    mock_forecast.get_growth_forecast = AsyncMock(return_value=[mock_metric])

    # 4. Recommendation Engine
    mock_rec_engine = MagicMock()
    mock_rec = MagicMock()
    mock_rec.category = MagicMock(value="security")  # for filter check
    mock_rec.priority = MagicMock(value="critical")
    mock_rec.status = MagicMock(value="new")
    mock_rec.to_dict.return_value = {"id": "rec1", "title": "Fix it"}

    mock_rec_engine.get_recommendations = AsyncMock(return_value=[mock_rec])
    mock_rec_engine.generate_recommendations = AsyncMock(return_value=[mock_rec])
    mock_rec_engine.update_status = AsyncMock(return_value=True)

    # Patch objects in the router module where they are used
    # Because router is already imported by app.main
    monkeypatch.setattr("app.domains.ai.router.ai_orchestrator", mock_orch)
    monkeypatch.setattr("app.domains.ai.router.ai_anomaly_service", mock_anomaly)
    monkeypatch.setattr("app.domains.ai.router.forecasting_service", mock_forecast)
    monkeypatch.setattr("app.domains.ai.router.recommendation_engine", mock_rec_engine)

    # 5. Performance Collector
    # Patch module where it is imported in router functions
    # router functions do: from app.domains.ai.performance import ...
    # So we must patch the module `app.domains.ai.performance` in sys.modules
    mock_perf = MagicMock()
    mock_perf.perf_collector.get_stats.return_value = {"latency_p95": 10}
    mock_perf.report_cache.stats = {"hits": 1}
    mock_perf.severity_cache.stats = {"hits": 1}

    import sys

    # We need to simulate the module
    sys.modules["app.domains.ai.performance"] = mock_perf


@pytest.fixture
async def client_ai(mock_ai_services):
    """Client authenticated as superuser."""
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_ai_status(client_ai):
    response = await client_ai.get("/api/v1/ai/status")
    assert response.status_code == status.HTTP_200_OK, response.text
    assert response.json()["ai_active"] is True


@pytest.mark.asyncio
async def test_get_full_analysis(client_ai):
    response = await client_ai.get("/api/v1/ai/analysis/full")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["status"] == "complete"


@pytest.mark.asyncio
async def test_get_security_warnings(client_ai):
    response = await client_ai.get("/api/v1/ai/security/early-warning")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["risk_score"] == 60


@pytest.mark.asyncio
async def test_get_ai_insights(client_ai):
    response = await client_ai.get("/api/v1/ai/insights")
    assert response.status_code == status.HTTP_200_OK
    insights = response.json()
    assert len(insights) > 0
    # Should have anomaly, forecast, and recommendation (since risk > 50)
    types = [i["type"] for i in insights]
    assert "anomaly" in types
    assert "prediction" in types
    assert "recommendation" in types


@pytest.mark.asyncio
async def test_get_recommendations(client_ai):
    response = await client_ai.get("/api/v1/ai/recommendations")
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) == 1


@pytest.mark.asyncio
async def test_generate_recommendations(client_ai):
    response = await client_ai.post("/api/v1/ai/recommendations/generate")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["success"] is True


@pytest.mark.asyncio
async def test_update_recommendation_status(client_ai):
    response = await client_ai.patch(
        "/api/v1/ai/recommendations/rec1/status?status=in_progress",
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["success"] is True


@pytest.mark.asyncio
async def test_get_recommendations_summary(client_ai):
    response = await client_ai.get("/api/v1/ai/recommendations/summary")
    assert response.status_code == status.HTTP_200_OK
    summary = response.json()
    assert summary["total"] == 1
    # Check dict structure
    assert "by_priority" in summary


@pytest.mark.asyncio
async def test_get_performance_stats(client_ai):
    response = await client_ai.get("/api/v1/ai/performance/stats")
    assert response.status_code == status.HTTP_200_OK
    stats = response.json()
    assert "overall" in stats
