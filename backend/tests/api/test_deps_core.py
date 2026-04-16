import uuid
from unittest.mock import AsyncMock, Mock, patch

import pytest
from app.api.deps import (
    PermissionChecker,
    ResourceOwnershipChecker,
    get_optional_user,
    get_request_fingerprint,
    validate_request_context,
)
from app.domains.identity.models.auth_types_model import Permission
from app.domains.identity.models.role_model import AdminRole
from fastapi import HTTPException


class TestAPIDependencies:
    # -------------------------------------------------------------------------
    # PermissionChecker
    # -------------------------------------------------------------------------
    def test_permission_checker_superuser(self):
        """Superuser bypasses permission check."""
        checker = PermissionChecker(Permission.IAM_READ)
        user = Mock()
        user.is_superuser = True
        assert checker(user) is True

    def test_permission_checker_success(self):
        """User with permission passes check."""
        checker = PermissionChecker(Permission.IAM_READ)
        user = Mock()
        user.is_superuser = False
        user.has_perm = Mock(return_value=True)
        assert checker(user) is True

    def test_permission_checker_failure(self):
        """User without permission fails check."""
        checker = PermissionChecker(Permission.IAM_READ)
        user = Mock()
        user.is_superuser = False
        user.has_perm = Mock(return_value=False)
        user.id = 1
        user.username = "test"
        user.admin_role = AdminRole.VIEWER

        with pytest.raises(HTTPException) as exc:
            checker(user)
        assert exc.value.status_code == 403
        assert "Access denied" in exc.value.detail

    # -------------------------------------------------------------------------
    # ResourceOwnershipChecker
    # -------------------------------------------------------------------------
    def test_ownership_superuser_bypass(self):
        """Superuser bypasses ownership check if allowed."""
        checker = ResourceOwnershipChecker(resource_user_id=999, allow_superuser=True)
        user = Mock()
        user.is_superuser = True
        assert checker(user) is True

    def test_ownership_superuser_enforced(self):
        """Superuser fails if allow_superuser=False."""
        checker = ResourceOwnershipChecker(resource_user_id=999, allow_superuser=False)
        user = Mock()
        user.is_superuser = True
        user.id = 1
        user.public_id = uuid.uuid4()

        with pytest.raises(HTTPException) as exc:
            checker(user)
        assert exc.value.status_code == 403

    def test_ownership_int_success(self):
        """Owner matches by integer ID."""
        checker = ResourceOwnershipChecker(resource_user_id=123)
        user = Mock()
        user.is_superuser = False
        user.id = 123
        assert checker(user) is True

    def test_ownership_uuid_success(self):
        """Owner matches by UUID."""
        uid = uuid.uuid4()
        checker = ResourceOwnershipChecker(resource_user_id=uid)
        user = Mock()
        user.is_superuser = False
        user.public_id = uid
        assert checker(user) is True

    def test_ownership_str_success(self):
        """Owner matches by string representation."""
        checker = ResourceOwnershipChecker(resource_user_id="123")
        user = Mock()
        user.is_superuser = False
        user.id = 123
        assert checker(user) is True

    def test_ownership_failure(self):
        """Non-owner fails check."""
        checker = ResourceOwnershipChecker(resource_user_id=999)
        user = Mock()
        user.is_superuser = False
        user.id = 1
        user.public_id = uuid.uuid4()

        with pytest.raises(HTTPException) as exc:
            checker(user)
        assert exc.value.status_code == 403

    # -------------------------------------------------------------------------
    # Request Fingerprint
    # -------------------------------------------------------------------------
    def test_fingerprint_generation(self):
        """Test fingerprint generation is deterministic."""
        request = Mock()
        request.client.host = "1.2.3.4"
        request.headers = {
            "User-Agent": "TestBot",
            "Accept-Language": "en-US",
            "Accept-Encoding": "gzip",
        }

        fp1 = get_request_fingerprint(request)
        fp2 = get_request_fingerprint(request)

        assert len(fp1) == 16
        assert fp1 == fp2  # Deterministic

    # -------------------------------------------------------------------------
    # Optional User
    # -------------------------------------------------------------------------
    @pytest.mark.asyncio
    async def test_optional_user_no_token(self):
        """Test get_optional_user returns None when no token provided."""
        user = await get_optional_user(Mock(), token=None)
        assert user is None

    @pytest.mark.asyncio
    @patch("app.api.deps.decode_token")
    async def test_optional_user_invalid_token(self, mock_decode):
        """Test get_optional_user returns None on invalid token."""
        mock_decode.side_effect = ValueError("Invalid token")
        user = await get_optional_user(Mock(), token="invalid")
        assert user is None

    @pytest.mark.asyncio
    @patch("app.api.deps.decode_token")
    async def test_optional_user_success(self, mock_decode):
        """Test get_optional_user returns user on valid token."""
        uid = uuid.uuid4()
        mock_decode.return_value = {"sub": str(uid)}

        session = AsyncMock()
        mock_result = Mock()
        mock_user = Mock()
        mock_user.is_active = True
        mock_user.is_locked = False
        mock_user.is_deleted = False
        mock_result.scalars.return_value.first.return_value = mock_user
        session.execute.return_value = mock_result

        user = await get_optional_user(session, token="valid")
        assert user == mock_user

    # -------------------------------------------------------------------------
    # Request Context (Zero Trust)
    # -------------------------------------------------------------------------
    @patch("app.api.deps.settings")
    @patch("app.api.deps._check_ip_whitelist")
    @pytest.mark.asyncio
    async def test_validate_context_whitelist(self, mock_whitelist, mock_settings):
        """Test whitelist is checked if enabled."""
        mock_settings.ENABLE_IP_WHITELIST = True
        mock_settings.BLOCKED_IP_RANGES = []

        request = Mock()
        request.client.host = "1.2.3.4"  # Public IP
        request.headers = {}

        await validate_request_context(request)
        mock_whitelist.assert_called_once_with("1.2.3.4")

    @patch("app.api.deps.settings")
    @patch("app.api.deps._check_ip_blacklist")
    @pytest.mark.asyncio
    async def test_validate_context_blacklist(self, mock_blacklist, mock_settings):
        """Test blacklist is checked if configured."""
        mock_settings.ENABLE_IP_WHITELIST = False
        mock_settings.BLOCKED_IP_RANGES = ["10.0.0.0/8"]

        request = Mock()
        request.client.host = "1.2.3.4"
        request.headers = {}

        await validate_request_context(request)
        mock_blacklist.assert_called_once_with("1.2.3.4")
