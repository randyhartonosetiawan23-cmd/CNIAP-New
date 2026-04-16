from datetime import datetime
from unittest.mock import Mock, patch

import pytest
from app.api._helpers import (
    _check_ip_blacklist,
    _check_ip_whitelist,
    _validate_user_status,
)
from fastapi import HTTPException


class TestAPIHelpers:
    # -------------------------------------------------------------------------
    # IP Whitelist
    # -------------------------------------------------------------------------
    @patch("app.api._helpers.settings")
    def test_whitelist_success(self, mock_settings):
        """Test IP whitelist with valid IP."""
        mock_settings.ALLOWED_IP_RANGES = ["192.168.1.0/24"]
        assert _check_ip_whitelist("192.168.1.100") is True

    @patch("app.api._helpers.settings")
    def test_whitelist_failure(self, mock_settings):
        """Test IP whitelist with invalid IP."""
        mock_settings.ALLOWED_IP_RANGES = ["192.168.1.0/24"]
        with pytest.raises(HTTPException) as exc:
            _check_ip_whitelist("10.0.0.1")
        assert exc.value.status_code == 403

    @patch("app.api._helpers.settings")
    def test_whitelist_invalid_ip_format(self, mock_settings):
        """Test IP whitelist with malformed IP string."""
        mock_settings.ALLOWED_IP_RANGES = ["192.168.1.0/24"]
        with pytest.raises(HTTPException) as exc:
            # "invalid" raises ValueError in ipaddress -> caught -> HTTPException
            _check_ip_whitelist("not_an_ip")
        assert exc.value.status_code == 403

    # -------------------------------------------------------------------------
    # IP Blacklist
    # -------------------------------------------------------------------------
    @patch("app.api._helpers.settings")
    def test_blacklist_hit(self, mock_settings):
        """Test IP blacklist stops request."""
        mock_settings.BLOCKED_IP_RANGES = ["10.10.10.0/24"]
        with pytest.raises(HTTPException) as exc:
            _check_ip_blacklist("10.10.10.5")
        assert exc.value.status_code == 403

    @patch("app.api._helpers.settings")
    def test_blacklist_pass(self, mock_settings):
        """Test IP blacklist allows safe IP."""
        mock_settings.BLOCKED_IP_RANGES = ["10.10.10.0/24"]
        # Should return None (no exception)
        assert _check_ip_blacklist("192.168.1.1") is None

    @patch("app.api._helpers.settings")
    def test_blacklist_invalid_format(self, mock_settings):
        """Test IP blacklist handles invalid IP gracefully (logs only)."""
        mock_settings.BLOCKED_IP_RANGES = ["10.10.10.0/24"]
        # Should just log and return None (safe fail)
        assert _check_ip_blacklist("not_an_ip") is None

    # -------------------------------------------------------------------------
    # User Status Validation
    # -------------------------------------------------------------------------
    def test_validate_deleted_user(self):
        """Test that deleted users are rejected."""
        user = Mock()
        user.is_deleted = True
        user.id = 1

        with pytest.raises(HTTPException) as exc:
            _validate_user_status(user, "127.0.0.1")
        assert exc.value.status_code == 404
        assert "no longer exists" in exc.value.detail

    def test_validate_inactive_user(self):
        """Test that inactive users are rejected."""
        user = Mock()
        user.is_deleted = False
        user.is_active = False
        user.id = 1

        with pytest.raises(HTTPException) as exc:
            _validate_user_status(user, "127.0.0.1")
        assert exc.value.status_code == 403
        assert "inactive" in exc.value.detail

    def test_validate_locked_user(self):
        """Test that locked users are rejected."""
        user = Mock()
        user.is_deleted = False
        user.is_active = True
        user.is_locked = True
        user.locked_until = datetime.now()
        user.id = 1

        with pytest.raises(HTTPException) as exc:
            _validate_user_status(user, "127.0.0.1")
        assert exc.value.status_code == 403
        assert "locked" in exc.value.detail

    def test_validate_valid_user(self):
        """Test that valid users pass."""
        user = Mock()
        user.is_deleted = False
        user.is_active = True
        user.is_locked = False
        # Should return None
        assert _validate_user_status(user, "127.0.0.1") is None
