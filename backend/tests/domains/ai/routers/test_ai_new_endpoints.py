"""
Unit tests for the 5 new AI endpoints added in the March 2026 sprint:
  - GET  /ai/anomalies/history
  - PATCH /ai/anomalies/{anomaly_id}/resolve
  - GET  /ai/models/status
  - POST /ai/models/train
  - POST /ai/reasoning/analyze
"""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient

# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------


def _make_superuser() -> AdminUser:
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]
    mock_role._sa_instance_state = MagicMock()
    return AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        hashed_password="hash",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )


async def _mock_session_gen():
    """Async generator that yields a fresh AsyncMock session."""
    yield AsyncMock()


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
async def client():
    """Plain authenticated client — no AI service mocking."""
    app.dependency_overrides[get_session] = _mock_session_gen
    app.dependency_overrides[get_current_user] = _make_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as ac:
        yield ac

    app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# GET /ai/anomalies/history
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_anomaly_history_returns_empty_on_db_error(client):
    """When the DB raises, the endpoint should return empty list (not crash)."""
    response = await client.get("/api/v1/ai/anomalies/history")
    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert "total" in body
    assert "events" in body
    assert isinstance(body["events"], list)


@pytest.mark.asyncio
async def test_anomaly_history_respects_hours_param(client):
    response = await client.get("/api/v1/ai/anomalies/history?hours=48")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["hours"] == 48


@pytest.mark.asyncio
async def test_anomaly_history_invalid_hours_rejected(client):
    """hours > 168 should be rejected by Query validator."""
    response = await client.get("/api/v1/ai/anomalies/history?hours=999")
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


@pytest.mark.asyncio
async def test_anomaly_history_with_db_events(monkeypatch):
    """Mock DB to return a real-looking anomaly event."""
    from app.domains.ai.schemas import AnomalySeverity

    # Build a fake DB event
    fake_event = MagicMock()
    fake_event.id = uuid4()
    fake_event.timestamp = datetime.now(UTC)
    fake_event.type = "port_scan"
    fake_event.severity = AnomalySeverity.HIGH
    fake_event.description = "Port scan detected"
    fake_event.affected_entity = "192.168.1.100"
    fake_event.confidence_score = 0.85
    fake_event.action_taken = None
    fake_event.is_resolved = False
    fake_event.source = "rust_engine"
    fake_event.narrative_report = "Scan from single IP"

    # Mock the session used inside the endpoint
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [fake_event]

    async def _session_with_event():
        mock_session = AsyncMock()
        mock_session.execute = AsyncMock(return_value=mock_result)
        yield mock_session

    app.dependency_overrides[get_session] = _session_with_event
    app.dependency_overrides[get_current_user] = _make_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as ac:
        response = await ac.get("/api/v1/ai/anomalies/history")

    app.dependency_overrides.clear()

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["total"] == 1
    assert body["events"][0]["type"] == "port_scan"
    assert body["events"][0]["severity"] == "high"


# ---------------------------------------------------------------------------
# PATCH /ai/anomalies/{anomaly_id}/resolve
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_resolve_anomaly_not_found():
    """Returns 404 when anomaly ID not found in DB."""
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None

    async def _session_no_event():
        mock_session = AsyncMock()
        mock_session.execute = AsyncMock(return_value=mock_result)
        yield mock_session

    app.dependency_overrides[get_session] = _session_no_event
    app.dependency_overrides[get_current_user] = _make_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as ac:
        response = await ac.patch(f"/api/v1/ai/anomalies/{uuid4()}/resolve")

    app.dependency_overrides.clear()

    assert response.status_code == status.HTTP_404_NOT_FOUND
    body = response.json()
    # The API wraps HTTPException into {"message": "...", "meta": {...}, "data": null}
    error_text = (body.get("detail") or body.get("message") or "").lower()
    assert "not found" in error_text


@pytest.mark.asyncio
async def test_resolve_anomaly_success():
    """Marks an anomaly as resolved and returns success=True."""
    fake_event = MagicMock()
    fake_event.is_resolved = False
    fake_event.action_taken = None

    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = fake_event

    anomaly_id = str(uuid4())

    async def _session_with_event():
        mock_session = AsyncMock()
        mock_session.execute = AsyncMock(return_value=mock_result)
        yield mock_session

    app.dependency_overrides[get_session] = _session_with_event
    app.dependency_overrides[get_current_user] = _make_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as ac:
        response = await ac.patch(f"/api/v1/ai/anomalies/{anomaly_id}/resolve")

    app.dependency_overrides.clear()

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["success"] is True
    assert body["id"] == anomaly_id
    assert body["resolved_by"] == "admin"
    assert fake_event.is_resolved is True


@pytest.mark.asyncio
async def test_resolve_anomaly_invalid_uuid(client):
    """Non-UUID anomaly_id returns 422 Unprocessable Entity."""
    response = await client.patch("/api/v1/ai/anomalies/not-a-uuid/resolve")
    # Invalid UUID → 422 (client error), not 200 or 500
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


# ---------------------------------------------------------------------------
# GET /ai/models/status
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_model_status_returns_tier_info(client):
    """GET /ai/models/status should return tier1_active and tier2_active flags."""
    mock_infer = MagicMock()
    mock_infer.has_persistent_models = True
    mock_infer.get_status.return_value = {
        "isolation_forest": "loaded",
        "lstm_forecast": "loaded",
        "autoencoder": "not_loaded",
    }

    with patch("app.domains.ai.ml.inference_service.ml_inference_service", mock_infer):
        response = await client.get("/api/v1/ai/models/status")

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["tier1_active"] is True


@pytest.mark.asyncio
async def test_model_status_graceful_on_error(client):
    """If inference_service.get_status() raises, endpoint returns safe defaults."""
    mock_infer = MagicMock()
    mock_infer.has_persistent_models = False
    mock_infer.get_status.side_effect = RuntimeError("service unavailable")

    with patch("app.domains.ai.ml.inference_service.ml_inference_service", mock_infer):
        response = await client.get("/api/v1/ai/models/status")

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["tier1_active"] is True
    assert body["tier2_active"] is False


# ---------------------------------------------------------------------------
# POST /ai/models/train
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_trigger_training_already_running(client):
    """Returns success=False + already_running if training in progress."""
    mock_training = MagicMock()
    mock_training.is_training = True

    with patch("app.domains.ai.ml.training_service.ml_training_service", mock_training):
        response = await client.post("/api/v1/ai/models/train")

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["success"] is False
    assert body["status"] == "already_running"


@pytest.mark.asyncio
async def test_trigger_training_starts_successfully(client):
    """Returns success=True + training_started when not already running."""
    mock_training = MagicMock()
    mock_training.is_training = False
    mock_training.run_full_training_pipeline = AsyncMock(return_value=None)

    with patch("app.domains.ai.ml.training_service.ml_training_service", mock_training):
        response = await client.post("/api/v1/ai/models/train")

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["success"] is True
    assert body["status"] == "training_started"


# ---------------------------------------------------------------------------
# POST /ai/reasoning/analyze
# ---------------------------------------------------------------------------

SAMPLE_SIGNALS = [
    {
        "source": "radius",
        "severity": "warning",
        "entity_id": "user@campus.edu",
        "message": "Authentication failure from unknown IP",
        "timestamp": "2026-03-01T12:00:00Z",
    },
    {
        "source": "zabbix",
        "severity": "critical",
        "entity_id": "ap-building-a-01",
        "message": "Interface eth0 down",
        "timestamp": "2026-03-01T12:01:00Z",
    },
]


@pytest.mark.asyncio
async def test_reasoning_analyze_returns_hypotheses(client):
    """POST /ai/reasoning/analyze should return signals_processed + hypotheses."""
    from app.domains.ai.reasoning_engine import Hypothesis

    mock_hypothesis = Hypothesis(
        confidence_score=0.85,
        summary="Potential credential attack correlated with infra issue",
        root_cause_candidate="Coordinated attack from external IP",
        recommended_action="Block source IP and alert admin",
        contributing_signals=[],
        risk_level="high",
    )

    mock_engine_instance = MagicMock()
    mock_engine_instance.analyze = MagicMock(
        return_value=[mock_hypothesis],
    )  # sync method

    with patch(
        "app.domains.ai.reasoning_engine.ReasoningEngine",
        return_value=mock_engine_instance,
    ):
        response = await client.post(
            "/api/v1/ai/reasoning/analyze",
            json=SAMPLE_SIGNALS,
        )

    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["signals_processed"] == 2
    assert len(body["hypotheses"]) == 1
    assert body["hypotheses"][0]["confidence_score"] == 0.85
    assert body["hypotheses"][0]["risk_level"] == "high"


@pytest.mark.asyncio
async def test_reasoning_analyze_empty_signals(client):
    """Empty signal list should return 0 processed and no hypotheses."""
    response = await client.post("/api/v1/ai/reasoning/analyze", json=[])
    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["signals_processed"] == 0


@pytest.mark.asyncio
async def test_reasoning_analyze_graceful_on_parse_error(client):
    """Malformed signal timestamp is handled gracefully (not 500)."""
    bad_signals = [
        {
            "source": "radius",
            "severity": "info",
            "entity_id": "user@test.com",
            "message": "test",
            "timestamp": "NOT_A_VALID_DATETIME",
        },
    ]
    response = await client.post("/api/v1/ai/reasoning/analyze", json=bad_signals)
    # Should not crash — either 200 with error key or 422
    assert response.status_code in (
        status.HTTP_200_OK,
        status.HTTP_422_UNPROCESSABLE_ENTITY,
    )
