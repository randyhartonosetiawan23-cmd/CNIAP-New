"""
Comprehensive Tests for Session Service - 100% Coverage Target
"""

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, Mock, patch

import pytest
from app.domains.identity.models.session_model import AdminSession
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.services.session_service import (
    SessionService,
    session_service,
)
from sqlalchemy.exc import SQLAlchemyError


class TestSessionService:
    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.fixture
    def mock_user(self):
        return AdminUser(
            id=1,
            username="admin",
            email="admin@example.com",
            is_active=True,
        )

    @pytest.fixture
    def mock_admin_session(self, mock_user):
        return AdminSession(
            id=1,
            token_id="test_token",
            user_id=mock_user.id,
            ip_address="127.0.0.1",
            user_agent="TestAgent",
            created_at=datetime.now(UTC),
            expires_at=datetime.now(UTC) + timedelta(hours=8),
            is_active=True,
            mfa_verified=False,
        )

    async def test_generate_token_id(self):
        """Test token generation."""
        token = SessionService.generate_token_id()
        assert isinstance(token, str)
        assert len(token) > 0

    async def test_create_session_success(self, mock_session, mock_user):
        """Test successful session creation."""
        with patch.object(
            SessionService,
            "_is_trusted_device",
            return_value=True,
        ) as mock_trusted:
            session = await session_service.create_session(
                mock_session,
                user=mock_user,
                ip_address="127.0.0.1",
                device_fingerprint="fp123",
                skip_trusted_check=False,
            )

            assert session.user_id == mock_user.id
            assert session.is_trusted_device is True
            mock_session.add.assert_called_once()
            mock_session.commit.assert_called_once()
            mock_trusted.assert_called_once()

    async def test_create_session_db_error(self, mock_session, mock_user):
        """Test DB error during creation."""
        mock_session.commit.side_effect = SQLAlchemyError("DB Error")

        with pytest.raises(SQLAlchemyError):
            await session_service.create_session(
                mock_session,
                user=mock_user,
                ip_address="127.0.0.1",
            )

        mock_session.rollback.assert_called_once()

    async def test_is_trusted_device_true(self, mock_session):
        """Test trusted device check returns True (>=3 sessions)."""
        # Mock result.scalars().all() return value
        mock_result = Mock()
        mock_result.scalars().all.return_value = [
            AdminSession(),
            AdminSession(),
            AdminSession(),
        ]
        mock_session.execute.return_value = mock_result

        is_trusted = await session_service._is_trusted_device(mock_session, 1, "fp123")
        assert is_trusted is True

    async def test_is_trusted_device_false(self, mock_session):
        """Test trusted device check returns False (<3 sessions)."""
        mock_result = Mock()
        mock_result.scalars().all.return_value = [AdminSession(), AdminSession()]
        mock_session.execute.return_value = mock_result

        is_trusted = await session_service._is_trusted_device(mock_session, 1, "fp123")
        assert is_trusted is False

    async def test_validate_session_success(self, mock_session, mock_admin_session):
        """Test successful validation."""
        mock_result = Mock()
        mock_result.scalars().first.return_value = mock_admin_session
        mock_session.execute.return_value = mock_result

        # Mock can_access to return True
        with patch.object(AdminSession, "can_access", return_value=True):
            result = await session_service.validate_session(mock_session, "test_token")
            assert result == mock_admin_session

    async def test_validate_session_not_found(self, mock_session):
        """Test validation when session not found."""
        mock_result = Mock()
        mock_result.scalars().first.return_value = None
        mock_session.execute.return_value = mock_result

        result = await session_service.validate_session(mock_session, "invalid_token")
        assert result is None

    async def test_validate_session_denied(self, mock_session, mock_admin_session):
        """Test validation denied (expired/inactive)."""
        mock_result = Mock()
        mock_result.scalars().first.return_value = mock_admin_session
        mock_session.execute.return_value = mock_result

        # Mock can_access to return False
        with patch.object(AdminSession, "can_access", return_value=False):
            result = await session_service.validate_session(mock_session, "test_token")
            assert result is None

    async def test_update_activity_success(self, mock_session, mock_admin_session):
        """Test activity update success."""
        await session_service.update_activity(mock_session, mock_admin_session)
        mock_session.add.assert_called_with(mock_admin_session)
        mock_session.commit.assert_called_once()

    async def test_update_activity_db_error(self, mock_session, mock_admin_session):
        """Test activity update handles DB error."""
        mock_session.commit.side_effect = SQLAlchemyError("DB Error")

        # Should not raise exception
        await session_service.update_activity(mock_session, mock_admin_session)
        mock_session.rollback.assert_called_once()

    async def test_revoke_session_success(self, mock_session, mock_admin_session):
        """Test successful revocation."""
        mock_result = Mock()
        mock_result.scalars().first.return_value = mock_admin_session
        mock_session.execute.return_value = mock_result

        result = await session_service.revoke_session(mock_session, 1, "logout")

        assert result.is_active is False
        assert result.revoke_reason == "logout"
        mock_session.commit.assert_called_once()

    async def test_revoke_session_not_found(self, mock_session):
        """Test revocation not found."""
        mock_result = Mock()
        mock_result.scalars().first.return_value = None
        mock_session.execute.return_value = mock_result

        result = await session_service.revoke_session(mock_session, 999, "logout")
        assert result is None

    async def test_revoke_session_db_error(self, mock_session, mock_admin_session):
        """Test revocation DB error."""
        mock_result = Mock()
        mock_result.scalars().first.return_value = mock_admin_session
        mock_session.execute.return_value = mock_result
        mock_session.commit.side_effect = SQLAlchemyError("DB Error")

        with pytest.raises(SQLAlchemyError):
            await session_service.revoke_session(mock_session, 1, "logout")

        mock_session.rollback.assert_called_once()

    async def test_revoke_all_user_sessions(self, mock_session):
        """Test revoke all user sessions."""
        sessions = [
            AdminSession(id=1, is_active=True),
            AdminSession(id=2, is_active=True),
        ]
        mock_result = Mock()
        mock_result.scalars().all.return_value = sessions
        mock_session.execute.return_value = mock_result

        count = await session_service.revoke_all_user_sessions(
            mock_session,
            1,
            "security",
        )

        assert count == 2
        assert sessions[0].is_active is False
        assert sessions[1].is_active is False
        mock_session.commit.assert_called_once()

    async def test_revoke_all_exclude_session(self, mock_session):
        """Test verify exclude logic constructs correct query."""
        # This tests logic flow, query construction is harder to test with mocks
        # But we can verify no error
        mock_result = Mock()
        mock_result.scalars().all.return_value = []
        mock_session.execute.return_value = mock_result

        await session_service.revoke_all_user_sessions(
            mock_session,
            1,
            "password_change",
            exclude_session_id=5,
        )
        mock_session.execute.assert_called_once()

    async def test_revoke_all_db_error(self, mock_session):
        """Test revoke all DB error."""
        mock_result = Mock()
        mock_result.scalars().all.return_value = [AdminSession(id=1)]
        mock_session.execute.return_value = mock_result
        mock_session.commit.side_effect = SQLAlchemyError("DB Error")

        with pytest.raises(SQLAlchemyError):
            await session_service.revoke_all_user_sessions(mock_session, 1, "security")

        mock_session.rollback.assert_called_once()

    async def test_get_user_sessions_all(self, mock_session):
        """Test get all user sessions (active_only=False)."""
        mock_result = Mock()
        mock_result.scalars().all.return_value = [
            AdminSession(id=1),
            AdminSession(id=2),
        ]
        mock_session.execute.return_value = mock_result

        sessions = await session_service.get_user_sessions(
            mock_session,
            1,
            active_only=False,
        )
        assert len(sessions) == 2

    async def test_get_user_sessions_active_only(self, mock_session):
        """Test get user sessions active only."""
        mock_result = Mock()
        mock_result.scalars().all.return_value = [AdminSession(id=1)]
        mock_session.execute.return_value = mock_result

        sessions = await session_service.get_user_sessions(
            mock_session,
            1,
            active_only=True,
        )
        assert len(sessions) == 1
        mock_session.execute.assert_called_once()

    async def test_cleanup_expired_sessions(self, mock_session):
        """Test cleanup expired sessions."""
        sessions = [
            AdminSession(id=1, is_active=True),
            AdminSession(id=2, is_active=True),
        ]
        mock_result = Mock()
        mock_result.scalars().all.return_value = sessions
        mock_session.execute.return_value = mock_result

        count = await session_service.cleanup_expired_sessions(mock_session)

        assert count == 2
        assert sessions[0].is_active is False
        assert sessions[0].revoke_reason == "expired"
        mock_session.commit.assert_called_once()

    async def test_cleanup_expired_none_found(self, mock_session):
        """Test cleanup when no sessions are expired."""
        mock_result = Mock()
        mock_result.scalars().all.return_value = []
        mock_session.execute.return_value = mock_result

        count = await session_service.cleanup_expired_sessions(mock_session)

        assert count == 0
        mock_session.commit.assert_called_once()

    async def test_cleanup_expired_db_error(self, mock_session):
        """Test cleanup DB error."""
        mock_result = Mock()
        mock_result.scalars().all.return_value = [AdminSession(id=1)]
        mock_session.execute.return_value = mock_result
        mock_session.commit.side_effect = SQLAlchemyError("DB Error")

        with pytest.raises(SQLAlchemyError):
            await session_service.cleanup_expired_sessions(mock_session)

        mock_session.rollback.assert_called_once()
