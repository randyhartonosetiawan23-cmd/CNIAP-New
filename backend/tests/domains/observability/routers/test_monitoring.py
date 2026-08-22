from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.observability.models.monitoring_model import (
    AlertSeverity,
    AlertSource,
    AlertStatus,
    MonitoringAlert,
)
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]
    mock_role._sa_instance_state = MagicMock()

    return AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_monitoring_service(monkeypatch):
    from app.domains.observability.services.monitoring_service import monitoring_service

    # Use real objects for returns
    mock_alert = MonitoringAlert(
        id=1,
        source=AlertSource.ZABBIX,
        severity=AlertSeverity.CRITICAL,
        status=AlertStatus.ACTIVE,
        title="Test Alert",
        triggered_at=datetime.now(),
        description="Desc",
        host="host1",
        host_ip="1.2.3.4",
    )

    monkeypatch.setattr(
        monitoring_service,
        "handle_zabbix_webhook",
        AsyncMock(return_value=mock_alert),
    )
    monkeypatch.setattr(
        monitoring_service,
        "get_alerts",
        AsyncMock(return_value=[mock_alert]),
    )
    monkeypatch.setattr(
        monitoring_service,
        "get_active_alerts",
        AsyncMock(return_value=[mock_alert]),
    )
    monkeypatch.setattr(
        monitoring_service,
        "get_alert_by_id",
        AsyncMock(return_value=mock_alert),
    )
    monkeypatch.setattr(
        monitoring_service,
        "acknowledge_alert",
        AsyncMock(return_value=mock_alert),
    )
    monkeypatch.setattr(
        monitoring_service,
        "resolve_alert",
        AsyncMock(return_value=mock_alert),
    )
    monkeypatch.setattr(
        monitoring_service,
        "get_alert_summary",
        AsyncMock(return_value={"critical": 1}),
    )
    monkeypatch.setattr(
        monitoring_service,
        "get_device_status_summary",
        AsyncMock(return_value={"online": 1}),
    )

    monkeypatch.setattr(
        monitoring_service,
        "get_device_status_summary",
        AsyncMock(return_value={"online": 1}),
    )

    return monitoring_service


@pytest.fixture
def mock_correlation_service(monkeypatch):
    from app.domains.observability.services.correlation_service import (
        correlation_service,
    )

    mock_health = MagicMock()
    mock_health.status = "healthy"
    mock_health.score = 100
    mock_health.active_incidents = 0
    mock_health.critical_issues = []
    mock_health.degraded_services = []
    mock_health.recommendations = []
    mock_health.last_updated = datetime.now()

    monkeypatch.setattr(
        correlation_service,
        "get_network_health",
        AsyncMock(return_value=mock_health),
    )
    monkeypatch.setattr(
        correlation_service,
        "get_correlated_events",
        AsyncMock(return_value=[]),
    )
    monkeypatch.setattr(
        correlation_service,
        "sync_with_zabbix",
        AsyncMock(return_value=5),
    )
    monkeypatch.setattr(
        correlation_service,
        "correlate_events",
        AsyncMock(return_value=[]),
    )
    monkeypatch.setattr(
        correlation_service,
        "acknowledge_event",
        AsyncMock(return_value=True),
    )

    return correlation_service


@pytest.fixture
def mock_webhook_secret(monkeypatch):
    """Provide a deterministic webhook secret (endpoint requires it when set)."""
    from app.core.config import settings

    secret_value = "test-webhook-secret"
    secret = MagicMock()
    secret.get_secret_value.return_value = secret_value
    monkeypatch.setattr(settings, "ZABBIX_WEBHOOK_SECRET", secret)
    monkeypatch.setattr(settings, "WEBHOOK_SECRET", None)
    return {"X-Webhook-Secret": secret_value}


@pytest.fixture
async def client_monitoring(mock_monitoring_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_webhook_zabbix(client_monitoring, mock_webhook_secret):
    payload = {
        "event_id": "100",
        "trigger_id": "99",
        "trigger_name": "High CPU",
        "host": "server1",
        "severity": "High",
        "status": "PROBLEM",
        "event_time": "2026-01-01 10:00:00",
    }
    response = await client_monitoring.post(
        "/api/v1/monitoring/webhooks/zabbix",
        json=payload,
        headers=mock_webhook_secret,
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["status"] == "success"


@pytest.mark.asyncio
async def test_list_alerts(client_monitoring):
    response = await client_monitoring.get("/api/v1/monitoring/alerts")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["count"] == 1


@pytest.mark.asyncio
async def test_get_alert_active(client_monitoring):
    response = await client_monitoring.get("/api/v1/monitoring/alerts/active")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_acknowledge_alert(client_monitoring):
    response = await client_monitoring.post(
        "/api/v1/monitoring/alerts/1/acknowledge",
        json={
            "acknowledged_by": "admin",
        },
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["data"]["id"] == 1


@pytest.mark.asyncio
async def test_monitoring_summary(client_monitoring):
    response = await client_monitoring.get("/api/v1/monitoring/summary")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_webhook_error_handling(
    client_monitoring, mock_monitoring_service, mock_webhook_secret
):
    mock_monitoring_service.handle_zabbix_webhook.side_effect = Exception(
        "General Error",
    )
    payload = {
        "event_id": "101",
        "trigger_id": "99",
        "trigger_name": "Error Trig",
        "host": "server_err",
        "severity": "High",
        "status": "PROBLEM",
        "event_time": "2026-01-01 10:00:00",
    }
    response = await client_monitoring.post(
        "/api/v1/monitoring/webhooks/zabbix",
        json=payload,
        headers=mock_webhook_secret,
    )
    # Checks fail-safe return
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["status"] == "error"


@pytest.mark.asyncio
async def test_alert_not_found(client_monitoring, mock_monitoring_service):
    mock_monitoring_service.get_alert_by_id.return_value = None
    response = await client_monitoring.get("/api/v1/monitoring/alerts/999")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_acknowledge_alert_not_found(client_monitoring, mock_monitoring_service):
    mock_monitoring_service.acknowledge_alert.return_value = None
    response = await client_monitoring.post(
        "/api/v1/monitoring/alerts/999/acknowledge",
        json={"acknowledged_by": "user"},
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_resolve_alert(client_monitoring):
    response = await client_monitoring.post("/api/v1/monitoring/alerts/1/resolve")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_resolve_alert_not_found(client_monitoring, mock_monitoring_service):
    mock_monitoring_service.resolve_alert.return_value = None
    response = await client_monitoring.post("/api/v1/monitoring/alerts/999/resolve")
    assert response.status_code == status.HTTP_404_NOT_FOUND


# --- Network Correlation Tests ---


@pytest.mark.asyncio
async def test_network_health(client_monitoring, mock_correlation_service):
    response = await client_monitoring.get("/api/v1/monitoring/network/health")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["data"]["status"] == "healthy"


@pytest.mark.asyncio
async def test_correlated_events(client_monitoring, mock_correlation_service):
    response = await client_monitoring.get("/api/v1/monitoring/network/correlations")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_sync_correlations(client_monitoring, mock_correlation_service):
    response = await client_monitoring.post(
        "/api/v1/monitoring/network/correlations/sync",
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["data"]["correlations_found"] == 0


@pytest.mark.asyncio
async def test_acknowledge_correlation(client_monitoring, mock_correlation_service):
    # UUID valid
    uuid_str = "00000000-0000-0000-0000-000000000001"
    response = await client_monitoring.post(
        f"/api/v1/monitoring/network/correlations/{uuid_str}/acknowledge",
    )
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_acknowledge_correlation_invalid_uuid(client_monitoring):
    response = await client_monitoring.post(
        "/api/v1/monitoring/network/correlations/invalid-uuid/acknowledge",
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST


@pytest.mark.asyncio
async def test_acknowledge_correlation_not_found(
    client_monitoring,
    mock_correlation_service,
):
    mock_correlation_service.acknowledge_event.return_value = False
    uuid_str = "00000000-0000-0000-0000-000000000001"
    response = await client_monitoring.post(
        f"/api/v1/monitoring/network/correlations/{uuid_str}/acknowledge",
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND
