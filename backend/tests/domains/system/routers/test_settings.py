from unittest.mock import MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


async def get_mock_session():
    mock_session = MagicMock()
    yield mock_session


def get_mock_user():
    """Return a mock superuser for auth bypass."""
    return AdminUser(
        id=1,
        public_id="00000000-0000-0000-0000-000000000001",
        username="test_admin",
        email="admin@test.local",
        hashed_password="hashed",
        is_superuser=True,
        admin_role=AdminRole.SUPER_ADMIN,
    )


@pytest.fixture
def mock_settings(monkeypatch):
    # Patch the settings object in the endpoint module
    # Or patch attributes of app.core.config.settings
    from app.core.config import settings

    monkeypatch.setattr(settings, "PII_RETENTION_ENABLED", True)
    monkeypatch.setattr(settings, "PII_RETENTION_DAYS", 90)
    monkeypatch.setattr(settings, "PII_ANONYMIZE_AFTER_RETENTION", False)
    monkeypatch.setattr(settings, "PII_RETENTION_WARNING_THRESHOLD_DAYS", 365)
    return settings


@pytest.fixture
async def client_settings(mock_settings):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_user
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_get_privacy_settings(client_settings):
    response = await client_settings.get("/api/v1/settings/privacy")
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["retention_days"] == 90


@pytest.mark.asyncio
async def test_get_retention_options(client_settings):
    response = await client_settings.get("/api/v1/settings/privacy/options")
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) > 0


@pytest.mark.asyncio
async def test_update_privacy_settings(client_settings):
    response = await client_settings.put(
        "/api/v1/settings/privacy",
        json={
            "retention_days": 180,
        },
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json()["retention_days"] == 180
