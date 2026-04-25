from typing import TYPE_CHECKING

import pytest
from app.core.config import settings
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.identity.services.session_service import session_service
from app.security.manager import create_access_token, get_password_hash

if TYPE_CHECKING:
    from httpx import AsyncClient
    from sqlmodel.ext.asyncio.session import AsyncSession

# [ZERO TRUST] Strict verification of access control logic


@pytest.mark.asyncio
async def test_proxy_check_superuser_access(
    auth_async_client: AsyncClient,
) -> None:
    """
    Test that a Superuser gets authorized.
    Uses auth_async_client which is pre-authenticated as superuser.
    """
    response = await auth_async_client.get(
        f"{settings.API_V1_STR}/proxy/check",
        headers={
            "X-Forwarded-Uri": "/infra/zabbix",
            "X-Forwarded-For": "10.200.0.1",
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "authorized"
    assert data["role"] == "superuser"


@pytest.mark.asyncio
async def test_proxy_check_normal_user_denied(
    async_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    """
    Test that a Normal User is DENIED access.
    OWASP A01: Broken Access Control - Verified Mitigation.
    """
    # 1. Create Normal User
    normal_user = AdminUser(
        username="normal_user",
        email="normal@test.com",
        full_name="Normal User",
        hashed_password=get_password_hash("Password123!"),
        admin_role=AdminRole.NET_OPS,  # Not SUPER_ADMIN
        is_active=True,
        is_superuser=False,
    )
    db_session.add(normal_user)
    await db_session.commit()
    await db_session.refresh(normal_user)

    # 2. Create Session
    session = await session_service.create_session(
        db_session,
        user=normal_user,
        ip_address="127.0.0.1",
        user_agent="pytest",
        skip_trusted_check=True,
    )

    # 3. Create Token
    token = create_access_token(
        subject=str(normal_user.public_id),
        jti=session.token_id,
    )

    # 4. Request
    response = await async_client.get(
        f"{settings.API_V1_STR}/proxy/check",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Forwarded-Uri": "/infra/zabbix",
        },
    )

    # Expecting 403 Forbidden because they are authenticated but not authorized
    assert response.status_code == 403
    assert "Insufficient privileges" in response.json()["message"]


@pytest.mark.asyncio
async def test_proxy_check_unauthenticated_denied(
    async_client: AsyncClient,
) -> None:
    """
    Test that an Unauthenticated User is DENIED access.
    """
    response = await async_client.get(
        f"{settings.API_V1_STR}/proxy/check",
        headers={"X-Forwarded-Uri": "/infra/zabbix"},
    )
    # Expecting 401 Unauthorized
    assert response.status_code == 401
