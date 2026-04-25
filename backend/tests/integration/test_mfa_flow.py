from typing import TYPE_CHECKING

import pyotp
import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser
    from httpx import AsyncClient


@pytest.mark.asyncio
async def test_mfa_flow(async_client: AsyncClient, superuser: AdminUser, db_session):
    """
    Test 2-Step MFA Flow:
    1. Setup: Enable MFA for user
    2. Step 1: Login without OTP -> Expect MFA Challenge
    3. Step 2: Login with OTP -> Expect Access Token
    """
    # 1. Setup: Enable MFA
    secret = pyotp.random_base32()
    superuser.mfa_enabled = True
    superuser.mfa_secret = secret
    db_session.add(superuser)
    await db_session.commit()
    await db_session.refresh(superuser)

    login_data = {
        "username": superuser.username,
        "password": settings.FIRST_SUPERUSER_PASSWORD.get_secret_value(),
    }

    # 2. Step 1: Login without OTP
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token",
        json=login_data,
    )
    assert response.status_code == 200
    data = response.json()

    # Verify we got a challenge, not a token
    assert data.get("mfa_required") is True
    assert data.get("mfa_type") == "totp"
    assert "access_token" not in data

    # 3. Step 2: Login with Valid OTP
    totp = pyotp.TOTP(secret)
    valid_code = totp.now()

    login_data_with_otp = {**login_data, "otp_code": valid_code}

    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token",
        json=login_data_with_otp,
    )
    assert response.status_code == 200
    token_data = response.json()

    # Verify we got the token
    assert "access_token" in token_data
    assert token_data["token_type"] == "bearer"

    # 4. Step 3: Login with Invalid OTP
    login_data_invalid = {**login_data, "otp_code": "000000"}
    response = await async_client.post(
        f"{settings.API_V1_STR}/login/access-token",
        json=login_data_invalid,
    )
    assert response.status_code == 401
