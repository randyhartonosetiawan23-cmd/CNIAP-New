"""
Refined Unit Tests for Identity Domain API Endpoints.
Ensuring correct return value assertions and async behavior.
"""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import app.domains.identity.identity_api as api_mod
import pytest
from app.domains.identity.identity_api import (
    change_password,
    generate_recovery_codes,
    login,
    logout,
    mfa_enable,
)
from app.domains.identity.schemas.auth_flow_schema import (
    LoginRequest,
    PasswordChangeRequest,
)
from app.domains.identity.schemas.mfa_schema import MFAEnableRequest

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_session():
    session = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.close = AsyncMock()
    session.execute = AsyncMock()
    session.add = MagicMock()
    return session


@pytest.fixture(autouse=True)
def setup_identity_mocks():
    # Ensure utcnow exists
    if not hasattr(api_mod.auth_service, "utcnow"):
        api_mod.auth_service.utcnow = MagicMock(return_value=datetime.now(UTC))

    # Save originals
    orig_auth = api_mod.auth_service.authenticate_user
    orig_log = api_mod.auth_service.log_audit
    orig_mfa_enable = api_mod.mfa_service.enable_mfa
    orig_mfa_recovery = api_mod.mfa_service.generate_recovery_codes
    orig_session_create = api_mod.session_service.create_session

    # Assign AsyncMocks
    api_mod.auth_service.authenticate_user = AsyncMock()
    api_mod.auth_service.log_audit = AsyncMock()
    api_mod.mfa_service.enable_mfa = AsyncMock()
    api_mod.mfa_service.generate_recovery_codes = AsyncMock()
    api_mod.session_service.create_session = AsyncMock()

    yield

    # Restore
    api_mod.auth_service.authenticate_user = orig_auth
    api_mod.auth_service.log_audit = orig_log
    api_mod.mfa_service.enable_mfa = orig_mfa_enable
    api_mod.mfa_service.generate_recovery_codes = orig_mfa_recovery
    api_mod.session_service.create_session = orig_session_create


async def test_login_mfa_required(mock_session):
    mock_user = MagicMock()
    mock_user.mfa_enabled = True
    api_mod.auth_service.authenticate_user.return_value = mock_user

    with patch(
        "app.domains.identity.identity_api.get_client_ip",
        return_value="1.2.3.4",
    ):
        login_data = LoginRequest(username="admin", password="password")
        request = MagicMock()

        result = await login(request, login_data, mock_session)
        assert result.mfa_required is True


async def test_mfa_enable_success(mock_session):
    user = MagicMock()
    request = MagicMock()
    setup_data = MFAEnableRequest(secret="secret", otp_code="123456")

    api_mod.mfa_service.enable_mfa.return_value = True

    result = await mfa_enable(request, user, mock_session, setup_data)
    assert result["success"] is True


async def test_generate_recovery_codes_success(mock_session):
    user = MagicMock()
    user.mfa_enabled = True
    request = MagicMock()

    api_mod.mfa_service.generate_recovery_codes.return_value = ["c1", "c2"]

    result = await generate_recovery_codes(request, user, mock_session)
    assert len(result.recovery_codes) == 2


async def test_change_password_success(mock_session):
    user = MagicMock()
    user.hashed_password = "hashed"
    user.token_version = 1
    user.mark_password_changed = MagicMock()
    body = PasswordChangeRequest(
        current_password="old_password_123",
        new_password="New_Password_123456#",
        confirm_password="New_Password_123456#",
    )

    with (
        patch("app.security.manager.verify_password", return_value=True),
        patch("app.security.manager.get_password_hash", return_value="new_hash"),
        patch("app.security.manager.create_access_token", return_value="token"),
    ):
        api_mod.session_service.create_session.return_value = MagicMock(token_id="id")
        request = MagicMock()
        request.headers = {}

        result = await change_password(request, user, mock_session, body)
        assert result["success"] is True
        assert user.hashed_password == "new_hash"


async def test_logout_success(mock_session):
    user = MagicMock()
    user.token_version = 1

    with patch(
        "app.domains.identity.identity_api.get_client_ip",
        return_value="1.2.3.4",
    ):
        request = MagicMock()
        result = await logout(request, user, mock_session)
        assert result["success"] is True
        assert user.token_version == 2
