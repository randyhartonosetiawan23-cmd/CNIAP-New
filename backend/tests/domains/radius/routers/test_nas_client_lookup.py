# [2026-05-19] engineer@sistem.id
# CHANGE  : Added unit tests for the /nas/client-lookup endpoint
# REASON  : Ensures proper token authorization, NAS lookup, decryption, and plaintext response serialization.
# IMPACT  : radius router tests, client-lookup validation
# REF     : none

from unittest.mock import AsyncMock, patch
import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app
from app.domains.radius.models.radius_models import Nas


@pytest.fixture
async def async_client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client


@pytest.mark.asyncio
async def test_lookup_nas_client_success(async_client):
    # Mock settings.RADIUS_SECRET
    from app.core.config import settings
    mock_secret_key = "Sejak2009@cniap#radius"
    
    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key
        
        # Mock nas_service.get_by_ip
        mock_nas = Nas(
            id=42,
            nasname="20.10.10.6",
            shortname="Adria",
            secret="decrypted_plaintext_secret_123",
            is_enabled=True,
            is_deleted=False
        )
        
        with patch("app.domains.radius.services.nas_service.nas_service.get_by_ip", new_callable=AsyncMock, return_value=mock_nas):
            resp = await async_client.get(
                "/api/v1/radius/nas-lookup",
                params={"ip": "20.10.10.6", "token": mock_secret_key}
            )
            assert resp.status_code == 200
            assert resp.headers["content-type"].startswith("text/plain")
            assert resp.text == "decrypted_plaintext_secret_123"


@pytest.mark.asyncio
async def test_lookup_nas_client_unauthorized(async_client):
    from app.core.config import settings
    mock_secret_key = "Sejak2009@cniap#radius"
    
    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key
        
        resp = await async_client.get(
            "/api/v1/radius/nas-lookup",
            params={"ip": "20.10.10.6", "token": "wrong_token_value"}
        )
        
        assert resp.status_code == 403
        assert resp.text == "Forbidden"


@pytest.mark.asyncio
async def test_lookup_nas_client_not_found(async_client):
    from app.core.config import settings
    mock_secret_key = "Sejak2009@cniap#radius"
    
    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key
        
        with patch("app.domains.radius.services.nas_service.nas_service.get_by_ip", new_callable=AsyncMock, return_value=None):
            resp = await async_client.get(
                "/api/v1/radius/nas-lookup",
                params={"ip": "9.9.9.9", "token": mock_secret_key}
            )
            
            assert resp.status_code == 404
            assert resp.text == "Client not found"
