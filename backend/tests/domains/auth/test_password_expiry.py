from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.identity_api import reset_expired_password
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.auth_flow_schema import PasswordResetExpiredRequest


# Mock User Factory
def create_mock_user(changed_days_ago=0, must_rotate=False):
    user = MagicMock(spec=AdminUser)
    user.id = 1
    user.username = "testuser"
    user.hashed_password = "hashed_secret"
    user.is_active = True
    user.is_locked = False
    user.must_rotate_password = must_rotate
    user.password_changed_at = datetime.now(UTC) - timedelta(days=changed_days_ago)
    return user


@pytest.mark.asyncio
async def test_reset_expired_password_flow():
    """Test the reset expired password flow with proper mocking."""
    # Setup Mocks
    mock_session = AsyncMock()
    mock_request = MagicMock()
    mock_request.client.host = "127.0.0.1"

    # Mock lookup
    mock_user = create_mock_user(changed_days_ago=100)
    mock_user.token_version = 1
    mock_user.mark_password_changed = MagicMock()

    # Mock verify_password to return True only for current password check
    # Return False for new password check (so it's not "same as old")
    def verify_side_effect(plain_password: str, hashed: str) -> bool:
        return plain_password == "old_valid"

    # Mock dependencies - include password validation bypass
    # We need to mock user_service since api now uses it
    with patch(
        "app.domains.identity.services.user_service.user_service.get_by_email",
        return_value=mock_user,
    ):
        with patch(
            "app.security.manager.verify_password", side_effect=verify_side_effect
        ):
            with patch(
                "app.security.manager.get_password_hash", return_value="new_hash"
            ):
                with patch(
                    "app.security.pwned_check.is_password_pwned", return_value=False
                ):
                    # EXECUTE
                    body = PasswordResetExpiredRequest(
                        username="testuser",
                        current_password="old_valid",
                        new_password="NewSecurePass123!",
                    )

                    # We also need to mock auth_service.log_audit since api calls it
                    with patch(
                        "app.domains.identity.services.auth_service.auth_service.log_audit",
                        new_callable=AsyncMock,
                    ) as mock_audit:
                        response = await reset_expired_password(
                            request=mock_request,
                            session=mock_session,
                            body=body,
                        )

                        # VERIFY
                        assert response["success"] is True
                        assert mock_user.hashed_password == "new_hash"
                        mock_user.mark_password_changed.assert_called_once()
                        mock_session.commit.assert_awaited_once()
                        mock_audit.assert_awaited()
