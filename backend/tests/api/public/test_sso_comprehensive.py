from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import respx
from app.api.public.sso import (
    generate_radius_username,
    generate_state_token,
    verify_state_token,
)

CLIENT_IP = "1.2.3.4"


def test_state_token_logic():
    """Test state token generation and verification."""
    token = generate_state_token(CLIENT_IP)
    assert len(token.split(":")) == 3

    # Success
    assert verify_state_token(token, CLIENT_IP) is True

    # Failure: Wrong IP
    assert verify_state_token(token, "9.9.9.9") is False

    # Failure: Malformed
    assert verify_state_token("badtoken", CLIENT_IP) is False

    # Failure: Expired
    with patch("app.api.public.sso.datetime") as mock_dt:
        # Generate token at t=100
        mock_dt.now.return_value = datetime(2026, 1, 1, 12, 0, 0, tzinfo=UTC)
        t_token = generate_state_token(CLIENT_IP)

        # Verify at t=1000 (expiry is 600)
        mock_dt.now.return_value = datetime(2026, 1, 1, 12, 15, 0, tzinfo=UTC)
        assert verify_state_token(t_token, CLIENT_IP) is False


def test_radius_username_generation():
    username = generate_radius_username("google", "test@example.com")
    assert username.startswith("oauth_g_")
    assert username.endswith("@example.com")


@pytest.mark.asyncio
async def test_sso_init_no_config(async_client):
    """Test SSO init fails when settings missing."""
    with patch("app.api.public.sso.settings") as mock_settings:
        mock_settings.GOOGLE_CLIENT_ID = None
        resp = await async_client.get("/api/public/portal/sso/google/init")
        assert resp.status_code == 503
        assert "not configured" in resp.json()["message"]


@pytest.mark.asyncio
async def test_sso_init_redirect(async_client):
    """Test SSO init redirect endpoint."""
    with patch("app.api.public.sso.settings") as mock_settings:
        mock_settings.GOOGLE_CLIENT_ID = "fake-id"
        mock_settings.GOOGLE_REDIRECT_URI = "https://fake.uri"
        mock_settings.PORTAL_HMAC_SECRET.get_secret_value.return_value = "fake-secret"
        resp = await async_client.get(
            "/api/public/portal/sso/google/init/redirect",
            follow_redirects=False,
        )
        assert resp.status_code == 302
        assert "accounts.google.com" in resp.headers["location"]


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_oauth_error(async_client):
    """Test handling of error from OAuth provider."""
    resp = await async_client.get(
        "/api/public/portal/sso/google/complete?error=access_denied&error_description=User+cancelled",
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "failed"
    assert "User cancelled" in resp.json()["message"]


@pytest.mark.asyncio
async def test_sso_complete_missing_params(async_client):
    """Test 400 on missing code/state."""
    resp = await async_client.get("/api/public/portal/sso/google/complete?code=abc")
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_sso_complete_invalid_state(async_client):
    """Test 400 on invalid state token."""
    resp = await async_client.get(
        "/api/public/portal/sso/google/complete?code=abc&state=invalid",
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_token_failure(async_client):
    """Test failure during token exchange."""
    state = generate_state_token("127.0.0.1")
    respx.post("https://oauth2.googleapis.com/token").respond(
        status_code=400,
        json={"error": "invalid_grant"},
    )

    resp = await async_client.get(
        f"/api/public/portal/sso/google/complete?code=abc&state={state}",
    )
    assert resp.json()["status"] == "failed"
    assert "exchange" in resp.json()["message"]


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_userinfo_failure(async_client):
    """Test failure during userinfo retrieval."""
    state = generate_state_token("127.0.0.1")
    respx.post("https://oauth2.googleapis.com/token").respond(
        json={"access_token": "fake_token"},
    )
    respx.get("https://openidconnect.googleapis.com/v1/userinfo").respond(
        status_code=401,
    )

    resp = await async_client.get(
        f"/api/public/portal/sso/google/complete?code=abc&state={state}",
    )
    assert resp.json()["status"] == "failed"
    assert "user information" in resp.json()["message"]


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_success_new_user(async_client):
    """Test full successful flow for a new user."""
    state = generate_state_token("127.0.0.1")
    respx.post("https://oauth2.googleapis.com/token").respond(
        json={"access_token": "fake_token"},
    )
    respx.get("https://openidconnect.googleapis.com/v1/userinfo").respond(
        json={
            "sub": "google_123",
            "email": "new@example.com",
            "email_verified": True,
            "name": "New User",
        },
    )

    mock_session = AsyncMock()
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = None  # No existing identity
    mock_session.execute.return_value = mock_result

    from app.api.deps import get_session
    from app.main import app

    app.dependency_overrides[get_session] = lambda: mock_session

    try:
        resp = await async_client.get(
            f"/api/public/portal/sso/google/complete?code=abc&state={state}",
        )
        assert resp.status_code == 200
        assert resp.json()["status"] == "success"
        mock_session.commit.assert_awaited_once()
    finally:
        app.dependency_overrides = {}


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_success_existing_user(async_client):
    """Test successful flow for an existing user."""
    state = generate_state_token("127.0.0.1")
    respx.post("https://oauth2.googleapis.com/token").respond(
        json={"access_token": "fake_token"},
    )
    respx.get("https://openidconnect.googleapis.com/v1/userinfo").respond(
        json={
            "sub": "google_123",
            "email": "ex@example.com",
            "email_verified": True,
        },
    )

    mock_session = AsyncMock()
    mock_result = MagicMock()
    mock_identity = MagicMock()
    mock_result.scalars.return_value.first.return_value = mock_identity
    mock_session.execute.return_value = mock_result

    from app.api.deps import get_session
    from app.main import app

    app.dependency_overrides[get_session] = lambda: mock_session

    try:
        resp = await async_client.get(
            f"/api/public/portal/sso/google/complete?code=abc&state={state}",
        )
        assert resp.status_code == 200
        assert resp.json()["status"] == "success"
        mock_session.commit.assert_awaited_once()
    finally:
        app.dependency_overrides = {}


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_exchange_exception(async_client):
    """Test generic exception during exchange."""
    state = generate_state_token("127.0.0.1")
    # Mock httpx raising exception
    with patch("httpx.AsyncClient.post", side_effect=Exception("Network error")):
        resp = await async_client.get(
            f"/api/public/portal/sso/google/complete?code=abc&state={state}",
        )
        assert resp.json()["status"] == "failed"
        assert "Authentication service error" in resp.json()["message"]


@pytest.mark.asyncio
@respx.mock
async def test_sso_complete_db_error(async_client):
    """Test session rollback on DB error."""
    state = generate_state_token("127.0.0.1")
    respx.post("https://oauth2.googleapis.com/token").respond(
        json={"access_token": "fake_token"},
    )
    respx.get("https://openidconnect.googleapis.com/v1/userinfo").respond(
        json={"sub": "1", "email": "e@e.com"},
    )

    mock_session = AsyncMock()
    mock_session.commit.side_effect = Exception("DB Error")

    from app.api.deps import get_session
    from app.main import app

    app.dependency_overrides[get_session] = lambda: mock_session

    try:
        resp = await async_client.get(
            f"/api/public/portal/sso/google/complete?code=abc&state={state}",
        )
        assert resp.json()["status"] == "failed"
        mock_session.rollback.assert_awaited_once()
    finally:
        app.dependency_overrides = {}


def test_verify_state_token_exception():
    """Test exception path in verify_state_token."""
    with patch("app.api.public.sso.settings") as mock_settings:
        # Trigger an error by having a bad secret access
        mock_settings.PORTAL_HMAC_SECRET.get_secret_value.side_effect = KeyError("oops")
        assert verify_state_token("1:2:3", "1.1.1.1") is False
