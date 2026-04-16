import uuid
from datetime import datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User and Session
def get_mock_user():
    user = MagicMock(spec=AdminUser)
    user.id = 1
    user.public_id = uuid.uuid4()
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_notification_service(monkeypatch):
    from app.domains.observability.services.notification_service import (
        notification_service,
    )

    # Mock data
    notification_id = uuid.uuid4()
    mock_note = {
        "id": notification_id,
        "type": "info",
        "title": "Test",
        "message": "Content",
        "timestamp": datetime.now().isoformat(),
        "read": False,
        "link": None,
    }

    monkeypatch.setattr(
        notification_service,
        "get_recent_notifications",
        AsyncMock(return_value=[mock_note]),
    )
    monkeypatch.setattr(
        notification_service,
        "mark_as_read",
        AsyncMock(return_value=True),
    )
    monkeypatch.setattr(
        notification_service,
        "mark_all_as_read",
        AsyncMock(return_value=5),
    )
    monkeypatch.setattr(
        notification_service,
        "create_notification",
        AsyncMock(return_value=None),
    )

    return notification_service


@pytest.fixture
async def client_notify(mock_notification_service):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_user
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_notifications(client_notify):
    response = await client_notify.get("/api/v1/notifications")
    assert response.status_code == status.HTTP_200_OK
    data = response.json()["data"]
    assert len(data) == 1
    assert data[0]["title"] == "Test"


@pytest.mark.asyncio
async def test_mark_notification_read(client_notify):
    nid = uuid.uuid4()
    response = await client_notify.post(f"/api/v1/notifications/{nid}/read")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["success"] is True


@pytest.mark.asyncio
async def test_mark_notification_not_found(client_notify, mock_notification_service):
    mock_notification_service.mark_as_read.return_value = False
    nid = uuid.uuid4()
    response = await client_notify.post(f"/api/v1/notifications/{nid}/read")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_mark_all_read(client_notify):
    response = await client_notify.post("/api/v1/notifications/read-all")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["count"] == 5


@pytest.mark.asyncio
async def test_trigger_test_notification(client_notify):
    response = await client_notify.post("/api/v1/notifications/test-trigger")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["success"] is True
