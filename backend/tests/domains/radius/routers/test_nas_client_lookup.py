# [2026-05-19] engineer@sistem.id
# CHANGE  : Added unit tests for the /nas/client-lookup endpoint
# REASON  : Ensures proper token authorization, NAS lookup, decryption, and plaintext response serialization.
# IMPACT  : radius router tests, client-lookup validation
# REF     : none

# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Align lookup tests with the existing header-only authentication contract.
# REASON  : Query-string credentials are rejected, but stale tests still described them as supported.
# IMPACT  : NAS lookup security contract regression coverage only.
# REF     : NAS-LOOKUP-HEADER-AUTH-2026-09-21

from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.models.radius_models import Nas
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def async_client():
    # [2026-08-21] Resolve app lazily: sibling suites may reload app.main and
    # swap the instance; a static import would pin the stale object.
    import app.main as _main

    transport = ASGITransport(app=_main.app)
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
            is_deleted=False,
        )

        with patch(
            "app.domains.radius.services.nas_service.nas_service.get_by_ip",
            new_callable=AsyncMock,
            return_value=mock_nas,
        ):
            resp = await async_client.get(
                "/api/v1/radius/nas-lookup",
                params={"ip": "20.10.10.6"},
                headers={"X-RADIUS-Lookup-Token": mock_secret_key},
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
            params={"ip": "20.10.10.6"},
            headers={"X-RADIUS-Lookup-Token": "wrong_token_value"},
        )

        assert resp.status_code == 403
        assert resp.text == "Forbidden"


@pytest.mark.asyncio
async def test_lookup_nas_client_not_found(async_client):
    from app.core.config import settings

    mock_secret_key = "Sejak2009@cniap#radius"

    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key

        with patch(
            "app.domains.radius.services.nas_service.nas_service.get_by_ip",
            new_callable=AsyncMock,
            return_value=None,
        ):
            resp = await async_client.get(
                "/api/v1/radius/nas-lookup",
                params={"ip": "9.9.9.9"},
                headers={"X-RADIUS-Lookup-Token": mock_secret_key},
            )

            assert resp.status_code == 404
            assert resp.text == "Client not found"


# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Cover header-canonical auth and rejection of query-string credentials.
# REASON  : Query-string credentials leak into logs/proxies; ADR-0004 requires
#           the header-only contract.
# IMPACT  : /radius/nas-lookup auth contract.
# REF     : NAS-LOOKUP-HEADER-AUTH-2026-08-21


@pytest.mark.asyncio
async def test_lookup_nas_client_header_auth_success(async_client):
    from app.core.config import settings

    mock_secret_key = "Sejak2009@cniap#radius"

    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key

        mock_nas = Nas(
            id=7,
            nasname="20.10.10.6",
            shortname="HeaderNAS",
            secret="header_secret_456",
            is_enabled=True,
            is_deleted=False,
        )

        with patch(
            "app.domains.radius.services.nas_service.nas_service.get_by_ip",
            new_callable=AsyncMock,
            return_value=mock_nas,
        ):
            resp = await async_client.get(
                "/api/v1/radius/nas-lookup",
                params={"ip": "20.10.10.6"},
                headers={"X-RADIUS-Lookup-Token": mock_secret_key},
            )

            assert resp.status_code == 200
            assert resp.text == "header_secret_456"


@pytest.mark.asyncio
async def test_lookup_nas_client_rejects_query_token_even_when_valid(async_client):
    from app.core.config import settings

    mock_secret_key = "Sejak2009@cniap#radius"

    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key

        with patch(
            "app.domains.radius.services.nas_service.nas_service.get_by_ip",
            new_callable=AsyncMock,
        ) as lookup:
            resp = await async_client.get(
                "/api/v1/radius/nas-lookup",
                params={"ip": "20.10.10.6", "token": mock_secret_key},
            )

            assert resp.status_code == 403
            assert resp.text == "Forbidden"
            lookup.assert_not_awaited()


@pytest.mark.asyncio
async def test_lookup_nas_client_missing_both_credentials(async_client):
    from app.core.config import settings

    mock_secret_key = "Sejak2009@cniap#radius"

    with patch.object(settings, "RADIUS_SECRET") as mock_secret:
        mock_secret.get_secret_value.return_value = mock_secret_key

        resp = await async_client.get(
            "/api/v1/radius/nas-lookup",
            params={"ip": "20.10.10.6"},
        )

        assert resp.status_code == 403
        assert resp.text == "Forbidden"
