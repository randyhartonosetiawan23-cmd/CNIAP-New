from typing import TYPE_CHECKING

import pytest
from app.core.config import settings
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.identity.services.session_service import session_service
from app.security.manager import create_access_token, get_password_hash

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlmodel.ext.asyncio.session import AsyncSession


@pytest.mark.asyncio
async def test_proxy_check_mfa_enforced_but_unverified(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """
    [SECURITY] Test MFA enforcement for IAP.
    If user has MFA enabled but session is NOT mfa_verified, access must be DENIED.
    """
    # 1. Create Superuser with MFA enabled
    mfa_user = AdminUser(
        username="mfa_superuser",
        email="mfa@test.com",
        full_name="MFA Superuser",
        hashed_password=get_password_hash("Password123!"),
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        mfa_enabled=True,  # MFA is ENABLED
        mfa_secret="JBSWY3DPEHPK3PXP",
    )
    db_session.add(mfa_user)
    await db_session.commit()
    await db_session.refresh(mfa_user)

    # 2. Create Session WITHOUT mfa_verified (Simulating login bypass or partial login)
    session = await session_service.create_session(
        db_session,
        user=mfa_user,
        ip_address="127.0.0.1",
        user_agent="pytest",
        mfa_verified=False,  # NOT VERIFIED
        skip_trusted_check=True,
    )

    # 3. Create Token
    token = create_access_token(
        subject=str(mfa_user.public_id),
        jti=session.token_id,
    )

    # 4. Request IAP Check
    response = await async_client.get(
        f"{settings.API_V1_STR}/proxy/check",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Forwarded-Uri": "/infra/zabbix",
        },
    )

    # [OWASP] Access must be denied because MFA is required but unverified
    assert response.status_code == 401
    assert "Session expired or invalid" in response.json()["message"]


@pytest.mark.asyncio
async def test_proxy_check_mfa_enforced_and_verified(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """
    [SECURITY] Test successful MFA access for IAP.
    If user has MFA enabled AND session is mfa_verified, access must be GRANTED.
    """
    # 1. Create Superuser with MFA enabled
    mfa_user = AdminUser(
        username="mfa_success_user",
        email="mfa_success@test.com",
        full_name="MFA Success User",
        hashed_password=get_password_hash("Password123!"),
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        mfa_enabled=True,
        mfa_secret="JBSWY3DPEHPK3PXP",
    )
    db_session.add(mfa_user)
    await db_session.commit()
    await db_session.refresh(mfa_user)

    # 2. Create Session WITH mfa_verified
    session = await session_service.create_session(
        db_session,
        user=mfa_user,
        ip_address="127.0.0.1",
        user_agent="pytest",
        mfa_verified=True,  # VERIFIED
        skip_trusted_check=True,
    )

    # 3. Create Token
    token = create_access_token(
        subject=str(mfa_user.public_id),
        jti=session.token_id,
    )

    # 4. Request IAP Check
    response = await async_client.get(
        f"{settings.API_V1_STR}/proxy/check",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Forwarded-Uri": "/infra/zabbix",
        },
    )

    # Expected success
    assert response.status_code == 200
    assert response.json()["status"] == "authorized"
