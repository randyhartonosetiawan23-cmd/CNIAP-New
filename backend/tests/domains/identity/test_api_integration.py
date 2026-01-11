import pytest
from app.core.config import settings
from httpx import AsyncClient

# NOTE: These tests use conftest.py fixtures (db_session, async_client, superuser)
# which properly set up test database with schema creation.


@pytest.mark.asyncio
async def test_login_flow_success(async_client: AsyncClient, superuser):
    """Test full login flow (happy path)."""
    # Use credentials from superuser fixture or settings
    login_data = {
        "username": superuser.email,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }

    response = await async_client.post(
        f"{settings.API_V1_STR}/auth/login", json=login_data
    )

    # Check for rate limit
    if response.status_code == 429:
        pytest.skip("Rate limit triggered")

    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"].lower() == "bearer"
    assert "user" in data
    assert data["user"]["email"] == superuser.email


@pytest.mark.asyncio
async def test_get_me_endpoint(auth_async_client: AsyncClient):
    """Test /me endpoint using authenticated client."""
    response = await auth_async_client.get(f"{settings.API_V1_STR}/auth/me")
    assert response.status_code == 200
    data = response.json()
    assert "user" in data
    assert "email" in data["user"]


@pytest.mark.asyncio
async def test_logout_endpoint(auth_async_client: AsyncClient):
    """Test logout."""
    response = await auth_async_client.post(f"{settings.API_V1_STR}/auth/logout")
    assert response.status_code == 200
    assert response.json()["success"] is True


@pytest.mark.asyncio
async def test_login_invalid_credentials(async_client: AsyncClient):
    """Test login with wrong password."""
    login_data = {
        "username": settings.FIRST_SUPERUSER_EMAIL,
        "password": "WrongPassword123!",
    }
    response = await async_client.post(
        f"{settings.API_V1_STR}/auth/login", json=login_data
    )
    assert response.status_code == 401
