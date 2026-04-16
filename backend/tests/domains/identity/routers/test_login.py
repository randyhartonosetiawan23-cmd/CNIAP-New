from datetime import UTC
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_session
from app.domains.identity.models.user_model import AdminUser
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


@pytest.fixture
def mock_login_deps(monkeypatch):
    # Import the actual singletons
    from app.domains.identity.services.account_security_service import account_security
    from app.domains.identity.services.auth_service import auth_service
    from app.domains.identity.services.session_service import session_service

    # 1. Mock Account Security Methods
    monkeypatch.setattr(account_security, "is_locked", MagicMock(return_value=False))
    monkeypatch.setattr(
        account_security,
        "get_lockout_remaining",
        MagicMock(return_value=0),
    )  # Needed for locked test
    monkeypatch.setattr(
        account_security,
        "record_failed_attempt",
        AsyncMock(return_value={"locked": False}),
    )
    monkeypatch.setattr(account_security, "record_successful_login", AsyncMock())

    # 2. Mock Auth Service Methods
    monkeypatch.setattr(auth_service, "increment_rate_limit", AsyncMock())
    monkeypatch.setattr(auth_service, "reset_rate_limit", AsyncMock())

    # 3. Mock Session Service Methods
    mock_session_obj = MagicMock()
    mock_session_obj.token_id = "test-jti"
    monkeypatch.setattr(
        session_service,
        "create_session",
        AsyncMock(return_value=mock_session_obj),
    )

    # Mock Security Manager
    monkeypatch.setattr(
        "app.security.manager.verify_password",
        MagicMock(return_value=True),
    )
    monkeypatch.setattr(
        "app.security.manager.create_access_token",
        MagicMock(return_value="fake-jwt-token"),
    )

    # Mock Cache (CRITICAL for Auth Service)
    from app.core.cache import cache

    monkeypatch.setattr(cache, "get", AsyncMock(return_value=None))
    monkeypatch.setattr(cache, "set", AsyncMock())
    monkeypatch.setattr(cache, "delete", AsyncMock())

    return {
        "acc_sec": account_security,
        "auth": auth_service,
        "session": session_service,
    }


async def get_mock_session_login():
    mock_session = AsyncMock()
    # Mock DB execute result for user lookup
    mock_result = MagicMock()
    mock_user = AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        hashed_password="hash",
        is_active=True,
        public_id="uuid",
        mfa_enabled=False,
    )
    # Mock can_login logic via object behavior or property if simpler
    # But since it's a real model instance, methods work if they rely on fields provided
    # However, DB methods might fail. Let's rely on fields.

    mock_result.scalar_one_or_none.return_value = mock_user
    mock_session.execute.return_value = mock_result
    yield mock_session


@pytest.fixture
async def client_login(mock_login_deps):
    app.dependency_overrides[get_session] = get_mock_session_login
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_login_success(client_login):
    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_200_OK, response.text
    assert "access_token" in response.json()


@pytest.mark.asyncio
async def test_login_locked(client_login, monkeypatch):
    from app.domains.identity.services.account_security_service import account_security

    # Patch methods on the singleton instance directly
    monkeypatch.setattr(account_security, "is_locked", MagicMock(return_value=True))
    monkeypatch.setattr(
        account_security,
        "get_lockout_remaining",
        MagicMock(return_value=60),
    )

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_423_LOCKED


@pytest.mark.asyncio
async def test_login_invalid_password(client_login, monkeypatch):
    # Mock verify_password to False
    monkeypatch.setattr(
        "app.security.manager.verify_password",
        MagicMock(return_value=False),
    )

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "wrong",
        },
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


@pytest.mark.asyncio
async def test_login_mfa_required(client_login, monkeypatch):
    # Mock DB to return user with MFA enabled
    async def get_mfa_user_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id="uuid",
            mfa_enabled=True,
            mfa_secret="BASE32SECRET",
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_mfa_user_session

    # Attempt without OTP
    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_200_OK
    assert response.json().get("mfa_required") is True


@pytest.mark.asyncio
async def test_login_mfa_verify_success(client_login, monkeypatch):
    async def get_mfa_user_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id="uuid",
            mfa_enabled=True,
            mfa_secret="BASE32SECRET",
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_mfa_user_session

    # Patch PyOTP
    mock_totp = MagicMock()
    mock_totp.verify.return_value = True
    monkeypatch.setattr("pyotp.TOTP", MagicMock(return_value=mock_totp))

    # Attempt WITH OTP
    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
            "otp_code": "123456",
        },
    )
    assert response.status_code == status.HTTP_200_OK
    assert "access_token" in response.json()


@pytest.mark.asyncio
async def test_login_user_not_found(client_login):
    async def get_no_user_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_no_user_session

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "unknown",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    if "detail" in response.json():
        assert "Invalid credentials" in response.json()["detail"]


@pytest.mark.asyncio
async def test_login_inactive_user(client_login):
    async def get_inactive_user_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="inactive",
            email="inactive@test.com",
            hashed_password="hash",
            is_active=False,
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_inactive_user_session

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "inactive",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    if "detail" in response.json():
        assert "Inactive user" in response.json()["detail"]


@pytest.mark.asyncio
async def test_login_invalid_otp(client_login, monkeypatch):
    async def get_mfa_user_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id="uuid",
            mfa_enabled=True,
            mfa_secret="BASE32SECRET",
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_mfa_user_session

    mock_totp = MagicMock()
    mock_totp.verify.return_value = False
    monkeypatch.setattr("pyotp.TOTP", MagicMock(return_value=mock_totp))

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
            "otp_code": "000000",
        },
    )
    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    if "detail" in response.json():
        assert "Invalid authentication code" in response.json()["detail"]


@pytest.mark.asyncio
async def test_login_triggers_lockout(client_login, monkeypatch):
    from app.domains.identity.services.account_security_service import account_security

    monkeypatch.setattr(
        "app.security.manager.verify_password",
        MagicMock(return_value=False),
    )

    monkeypatch.setattr(
        account_security,
        "record_failed_attempt",
        AsyncMock(
            return_value={
                "locked": True,
                "lockout_seconds": 300,
            },
        ),
    )

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "wrong",
        },
    )
    assert response.status_code == status.HTTP_423_LOCKED
    if "detail" in response.json():
        assert "Account locked" in response.json()["detail"]


@pytest.mark.asyncio
async def test_login_password_expired_force(client_login):
    async def get_forced_expiry_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id="uuid",
            must_rotate_password=True,
        )
        # can_login must be True for this check
        # Assuming AdminUser mocks behaviors
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_forced_expiry_session

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN
    if "detail" in response.json():
        assert "Password expired" in response.json()["detail"]


@pytest.mark.asyncio
async def test_login_account_disabled(client_login):
    async def get_disabled_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = MagicMock(spec=AdminUser)
        mock_user.id = 1
        mock_user.username = "disabled"
        mock_user.email = "disabled@test.com"
        mock_user.hashed_password = "hash"
        mock_user.is_active = True
        # Mock can_login to return False
        mock_user.can_login.return_value = False

        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_disabled_session

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "disabled",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_423_LOCKED


@pytest.mark.asyncio
async def test_login_mfa_missing_secret(client_login):
    async def get_mfa_missing_secret_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id="uuid",
            mfa_enabled=True,
            mfa_secret=None,  # Missing secret
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_mfa_missing_secret_session

    # Security: mfa_enabled=True but mfa_secret=None is a data-integrity violation.
    # The endpoint must deny login (500) rather than silently bypass MFA.

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
            "otp_code": "123456",
        },
    )
    # Login must be denied when MFA secret is missing — MFA bypass is not allowed.
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR


@pytest.mark.asyncio
async def test_login_password_expired_time(client_login, monkeypatch):
    from datetime import UTC, datetime, timedelta

    # Enable rotation settings
    monkeypatch.setattr("app.core.config.settings.PASSWORD_ROTATION_ENABLED", True)

    async def get_time_expired_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id="uuid",
            password_changed_at=datetime.now(UTC) - timedelta(days=1000),
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_time_expired_session

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.asyncio
async def test_test_token_endpoint(client_login):
    from datetime import datetime

    from app.api.deps import get_current_user

    # Override current_user dep
    mock_user = MagicMock(spec=AdminUser)
    mock_user.id = 1
    mock_user.public_id = "12345678-1234-5678-1234-567812345678"
    mock_user.username = "admin"
    mock_user.email = "admin@test.com"
    mock_user.full_name = "Admin User"
    mock_user.is_active = True
    mock_user.is_superuser = True
    mock_user.created_at = datetime(2023, 1, 1, tzinfo=UTC)
    mock_user.updated_at = None
    mock_user.last_login_at = None
    mock_user.mfa_enabled = False
    mock_user.last_login_ip = "127.0.0.1"
    mock_user.department = "IT"
    mock_user.extra_data = {}
    mock_user.role_slug = "super_admin"
    mock_user.role_name = "Super Admin"
    mock_user.require_password_change = False
    mock_user.must_rotate_password = False
    mock_user.role_id = "00000000-0000-0000-0000-000000000000"
    mock_user.role_obj = MagicMock()
    mock_user.role_obj.permissions = ["*"]
    mock_user.role_obj.name = "Super Admin"

    app.dependency_overrides[get_current_user] = lambda: mock_user

    response = await client_login.post("/api/v1/login/test-token")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_read_users_me_endpoint(client_login):
    from datetime import datetime

    from app.api.deps import get_current_user

    mock_user = MagicMock(spec=AdminUser)
    mock_user.id = 1
    mock_user.public_id = "12345678-1234-5678-1234-567812345678"
    mock_user.username = "admin"
    mock_user.email = "admin@test.com"
    mock_user.full_name = "Admin User"
    mock_user.is_active = True
    mock_user.is_superuser = True
    mock_user.created_at = datetime(2023, 1, 1, tzinfo=UTC)
    mock_user.updated_at = None
    mock_user.last_login_at = None
    mock_user.mfa_enabled = False
    mock_user.last_login_ip = "127.0.0.1"
    mock_user.department = "IT"
    mock_user.extra_data = {}
    mock_user.role_slug = "super_admin"
    mock_user.role_name = "Super Admin"
    mock_user.require_password_change = False
    mock_user.must_rotate_password = False
    mock_user.role_id = "00000000-0000-0000-0000-000000000000"
    mock_user.role_obj = MagicMock()
    mock_user.role_obj.permissions = ["*"]
    mock_user.role_obj.name = "Super Admin"

    app.dependency_overrides[get_current_user] = lambda: mock_user

    response = await client_login.get("/api/v1/login/me")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_login_missing_public_id(client_login):
    async def get_broken_user_session():
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_user = AdminUser(
            id=1,
            username="admin",
            email="admin@test.com",
            hashed_password="hash",
            is_active=True,
            public_id=None,
        )
        mock_result.scalar_one_or_none.return_value = mock_user
        mock_session.execute.return_value = mock_result
        yield mock_session

    app.dependency_overrides[get_session] = get_broken_user_session

    response = await client_login.post(
        "/api/v1/login/access-token",
        json={
            "username": "admin",
            "password": "password",
        },
    )
    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
