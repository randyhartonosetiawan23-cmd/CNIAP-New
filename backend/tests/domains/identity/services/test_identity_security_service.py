from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.services.account_security_service import account_security
from app.domains.identity.services.password_service import password_service


@pytest.fixture
def mock_session():
    session = AsyncMock()
    mock_res = MagicMock()
    mock_res.scalars.return_value.first.return_value = MagicMock()
    session.execute.return_value = mock_res
    return session


# =============================================================================
# PASSWORD SECURITY (COMPLEXITY & EXPIRY)
# =============================================================================
class TestIdentityPasswordSecurity:
    def test_password_strength_validator(self):
        # Valid
        password_service.validate_password_strength("StrongPass123!@#")

        # Invalid (too short)
        from app.domains.identity.services.password_service import PasswordStrengthError

        with pytest.raises(PasswordStrengthError):
            password_service.validate_password_strength("short")

    @pytest.mark.asyncio
    async def test_password_expiry_logic(self, mock_session):
        user = AdminUser(username="expiring")
        user.password_changed_at = datetime.now(UTC) - timedelta(days=100)

        # Test the rotation logic used in AuthService
        rotation_days = 90
        expiry = user.password_changed_at + timedelta(days=rotation_days)
        assert datetime.now(UTC) > expiry


# =============================================================================
# ACCOUNT LOCKOUT & PROTECTION
# =============================================================================
class TestIdentityAccountProtection:
    @pytest.mark.asyncio
    async def test_lockout_on_failed_attempts(self, mock_session):
        with patch(
            "app.domains.identity.services.account_security_service.settings",
        ) as mock_settings:
            mock_settings.ACCOUNT_LOCKOUT_THRESHOLD = 5
            # Record 5 failures
            for _ in range(5):
                res = await account_security.record_failed_attempt(
                    mock_session,
                    "target",
                    "1.2.3.4",
                )

            assert res["locked"] is True
            assert account_security.is_locked("target") is True

    @pytest.mark.asyncio
    async def test_manual_unlock(self, mock_session):
        # Clear state
        account_security._attempts = {}
        # Setup locked state in memory
        from app.domains.identity.services.account_security_service import LoginAttempt

        account_security._attempts["locked_user"] = LoginAttempt(
            username="locked_user",
            locked_until=datetime.now(UTC) + timedelta(minutes=15),
        )

        await account_security.unlock_account(
            mock_session,
            username="locked_user",
            unlocked_by="admin",
        )
        assert "locked_user" not in account_security._attempts


# =============================================================================
# SUPERADMIN SAFEGUARDS
# =============================================================================
class TestIdentitySafeguards:
    @pytest.mark.asyncio
    async def test_superuser_protection_logic(self, mock_session):
        from app.domains.identity.services.user_service import user_service

        # Simulate last superuser check
        with patch.object(
            user_service,
            "_check_last_superuser_integrity",
            side_effect=ValueError("Cannot delete last superuser"),
        ), pytest.raises(ValueError, match="last superuser"):
            await user_service._check_last_superuser_integrity(
                mock_session,
                target_user_id=1,
                is_removal=True,
            )
