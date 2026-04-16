from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.api.public.sso import (
    GOOGLE_TOKEN_URL,
    GOOGLE_USERINFO_URL,
    generate_state_token,
    verify_state_token,
)
from app.domains.hotspot.models import OAuthProvider, UserOAuthIdentity
from httpx import Response


# Helper test
def test_state_token_logic():
    # Needs valid secret configuration?
    # settings.PORTAL_HMAC_SECRET is SecretStr
    # In testing env, these might be set.
    ip = "127.0.0.1"
    token = generate_state_token(ip)
    assert verify_state_token(token, ip) is True
    assert verify_state_token(token, "1.2.3.4") is False  # IP Mismatch

    # Test tamper
    parts = token.split(":")
    tampered = f"{parts[0]}:{parts[1]}:invalid_sig"
    assert verify_state_token(tampered, ip) is False


@pytest.fixture
def mock_sso_config():
    with patch("app.api.public.sso.settings") as mock_settings:
        mock_settings.GOOGLE_CLIENT_ID = "g-id"
        mock_settings.GOOGLE_CLIENT_SECRET = "g-secret"
        mock_settings.GOOGLE_REDIRECT_URI = "http://callback"
        mock_settings.PORTAL_HMAC_SECRET.get_secret_value.return_value = "secret"
        mock_settings.PORTAL_SUCCESS_REDIRECT = "http://success"
        yield mock_settings


@pytest.mark.asyncio
async def test_google_init(async_client, mock_sso_config):
    resp = await async_client.get("/api/public/portal/sso/google/init")
    assert resp.status_code == 200
    data = resp.json()
    assert "accounts.google.com" in data["redirect_url"]
    assert "state" in data


@pytest.mark.asyncio
async def test_google_init_redirect(async_client, mock_sso_config):
    resp = await async_client.get(
        "/api/public/portal/sso/google/init/redirect",
        follow_redirects=False,
    )
    assert resp.status_code == 302
    assert "accounts.google.com" in resp.headers["location"]


@pytest.mark.asyncio
async def test_google_complete_success_new_user(
    async_client,
    mock_sso_config,
    respx_mock,
):
    # Mock Google Token
    respx_mock.post(GOOGLE_TOKEN_URL).mock(
        return_value=Response(200, json={"access_token": "valid-token"}),
    )
    # Mock User Info
    respx_mock.get(GOOGLE_USERINFO_URL).mock(
        return_value=Response(
            200,
            json={
                "sub": "12345",
                "email": "user@google.com",
                "email_verified": True,
                "name": "User",
                "picture": "pic",
            },
        ),
    )

    # Generate valid state to pass verification
    state = generate_state_token("127.0.0.1")
    # Note: async_client uses 127.0.0.1 usually or similar.
    # We might need to handle IP mismatch if client uses different IP.
    # We'll see.

    # Needs mock session for Identity creation
    mock_session = AsyncMock()
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = None  # No existing identity
    mock_session.execute.return_value = mock_result

    from app.api.deps import get_session
    from app.main import app

    app.dependency_overrides[get_session] = lambda: mock_session

    try:
        # Patch verify_state_token to skip IP/Time check issues in test
        with patch("app.api.public.sso.verify_state_token", return_value=True):
            resp = await async_client.get(
                "/api/public/portal/sso/google/complete",
                params={"code": "auth-code", "state": state},
            )

        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "success"
        assert data["user"]["email"] == "user@google.com"

        # Verify DB calls
        # Identity creation
        assert mock_session.add.call_count >= 2  # Identity + RadCheck + Event
        mock_session.commit.assert_awaited()
    finally:
        app.dependency_overrides = {}


@pytest.mark.asyncio
async def test_google_complete_existing_user(async_client, mock_sso_config, respx_mock):
    respx_mock.post(GOOGLE_TOKEN_URL).mock(
        return_value=Response(200, json={"access_token": "valid"}),
    )
    respx_mock.get(GOOGLE_USERINFO_URL).mock(
        return_value=Response(200, json={"sub": "12345", "email": "u@g.com"}),
    )

    mock_session = AsyncMock()
    # Existing Identity
    identity = UserOAuthIdentity(
        id=1,
        provider=OAuthProvider.GOOGLE,
        provider_user_id="12345",
        email="u@g.com",
        username="exist",
    )

    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = identity
    mock_session.execute.return_value = mock_result

    from app.api.deps import get_session
    from app.main import app

    app.dependency_overrides[get_session] = lambda: mock_session

    try:
        with patch("app.api.public.sso.verify_state_token", return_value=True):
            resp = await async_client.get(
                "/api/public/portal/sso/google/complete",
                params={"code": "c", "state": "s"},
            )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "success"
        # Check update logic
        assert identity.last_login_at is not None
    finally:
        app.dependency_overrides = {}


@pytest.mark.asyncio
async def test_google_complete_invalid_state(async_client, mock_sso_config):
    resp = await async_client.get(
        "/api/public/portal/sso/google/complete",
        params={"code": "c", "state": "invalid"},
    )
    assert resp.status_code == 400
    assert "Invalid or expired" in resp.json()["message"]


@pytest.mark.asyncio
async def test_google_complete_token_failure(async_client, mock_sso_config, respx_mock):
    respx_mock.post(GOOGLE_TOKEN_URL).mock(return_value=Response(400))

    with patch("app.api.public.sso.verify_state_token", return_value=True):
        resp = await async_client.get(
            "/api/public/portal/sso/google/complete",
            params={"code": "c", "state": "s"},
        )
    assert resp.status_code == 200
    assert resp.json()["status"] == "failed"
