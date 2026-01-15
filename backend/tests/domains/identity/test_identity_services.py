"""
Tests for Identity Domain Services.
- AccountSecurityService
- MFAService
- PasswordService
- SessionService
- ImportService
"""

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# =============================================================================
# AccountSecurityService Tests
# =============================================================================


class TestAccountSecurityService:
    """Test cases for AccountSecurityService."""

    @pytest.fixture
    def security_service(self):
        from app.domains.identity.services.account_security_service import AccountSecurityService
        return AccountSecurityService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_record_failed_login(self, security_service, mock_session):
        """Test recording failed login attempt."""
        result = await security_service.record_failed_login(
            mock_session,
            username="testuser",
            ip_address="10.0.0.1"
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_check_lockout_not_locked(self, security_service, mock_session):
        """Test checking lockout status when not locked."""
        with patch.object(security_service, 'get_failed_attempts') as mock_attempts:
            mock_attempts.return_value = 2  # Below threshold

            is_locked = await security_service.is_account_locked(
                mock_session,
                username="testuser"
            )

            assert is_locked is False

    @pytest.mark.asyncio
    async def test_check_lockout_is_locked(self, security_service, mock_session):
        """Test checking lockout status when locked."""
        with patch.object(security_service, 'get_failed_attempts') as mock_attempts:
            mock_attempts.return_value = 10  # Above threshold

            is_locked = await security_service.is_account_locked(
                mock_session,
                username="testuser"
            )

            assert is_locked is True

    @pytest.mark.asyncio
    async def test_clear_failed_attempts(self, security_service, mock_session):
        """Test clearing failed login attempts after successful login."""
        result = await security_service.clear_failed_attempts(
            mock_session,
            username="testuser"
        )

        assert result is True or result is None

    @pytest.mark.asyncio
    async def test_detect_suspicious_ip(self, security_service, mock_session):
        """Test detecting suspicious IP patterns."""
        with patch.object(security_service, 'get_ip_history') as mock_history:
            mock_history.return_value = [
                {"ip": "10.0.0.1", "country": "ID"},
                {"ip": "8.8.8.8", "country": "US"},  # Different country
                {"ip": "1.1.1.1", "country": "AU"},  # Another country
            ]

            suspicion = await security_service.analyze_login_pattern(
                mock_session,
                username="testuser",
                current_ip="200.200.200.200"  # New country
            )

            assert suspicion.get("suspicious") is True or suspicion.get("risk") == "high"


# =============================================================================
# MFAService Tests
# =============================================================================


class TestMFAService:
    """Test cases for MFAService."""

    @pytest.fixture
    def mfa_service(self):
        from app.domains.identity.services.mfa_service import MFAService
        return MFAService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_generate_totp_secret(self, mfa_service, mock_session):
        """Test generating TOTP secret for user."""
        result = await mfa_service.generate_secret(
            mock_session,
            user_id=1
        )

        assert "secret" in result
        assert "qr_code" in result or "uri" in result
        assert len(result["secret"]) >= 16

    @pytest.mark.asyncio
    async def test_verify_totp_valid(self, mfa_service, mock_session):
        """Test verifying valid TOTP code."""
        with patch('pyotp.TOTP') as mock_totp:
            mock_totp.return_value.verify.return_value = True

            is_valid = await mfa_service.verify_code(
                mock_session,
                user_id=1,
                code="123456"
            )

            assert is_valid is True

    @pytest.mark.asyncio
    async def test_verify_totp_invalid(self, mfa_service, mock_session):
        """Test verifying invalid TOTP code."""
        with patch('pyotp.TOTP') as mock_totp:
            mock_totp.return_value.verify.return_value = False

            is_valid = await mfa_service.verify_code(
                mock_session,
                user_id=1,
                code="000000"
            )

            assert is_valid is False

    @pytest.mark.asyncio
    async def test_generate_backup_codes(self, mfa_service, mock_session):
        """Test generating backup recovery codes."""
        codes = await mfa_service.generate_backup_codes(
            mock_session,
            user_id=1,
            count=10
        )

        assert len(codes) == 10
        assert all(len(code) >= 8 for code in codes)

    @pytest.mark.asyncio
    async def test_use_backup_code(self, mfa_service, mock_session):
        """Test using backup code (should invalidate it)."""
        with patch.object(mfa_service, 'get_backup_codes') as mock_get:
            mock_get.return_value = ["ABCD-1234", "EFGH-5678"]

            result = await mfa_service.use_backup_code(
                mock_session,
                user_id=1,
                code="ABCD-1234"
            )

            assert result is True

    @pytest.mark.asyncio
    async def test_disable_mfa(self, mfa_service, mock_session):
        """Test disabling MFA for user."""
        result = await mfa_service.disable_mfa(
            mock_session,
            user_id=1
        )

        assert result is True or result is None


# =============================================================================
# PasswordService Tests
# =============================================================================


class TestPasswordService:
    """Test cases for PasswordService."""

    @pytest.fixture
    def password_service(self):
        from app.domains.identity.services.password_service import PasswordService
        return PasswordService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_hash_password(self, password_service):
        """Test password hashing."""
        hashed = await password_service.hash_password("SecurePass123!")

        assert hashed is not None
        assert hashed != "SecurePass123!"
        assert len(hashed) > 20

    @pytest.mark.asyncio
    async def test_verify_password_correct(self, password_service):
        """Test verifying correct password."""
        hashed = await password_service.hash_password("TestPass123!")

        is_valid = await password_service.verify_password(
            plain_password="TestPass123!",
            hashed_password=hashed
        )

        assert is_valid is True

    @pytest.mark.asyncio
    async def test_verify_password_incorrect(self, password_service):
        """Test verifying incorrect password."""
        hashed = await password_service.hash_password("TestPass123!")

        is_valid = await password_service.verify_password(
            plain_password="WrongPass456!",
            hashed_password=hashed
        )

        assert is_valid is False

    @pytest.mark.asyncio
    async def test_validate_password_strength_weak(self, password_service):
        """Test validating weak password."""
        result = await password_service.validate_strength("password")

        assert result["valid"] is False
        assert len(result.get("errors", [])) > 0

    @pytest.mark.asyncio
    async def test_validate_password_strength_strong(self, password_service):
        """Test validating strong password."""
        result = await password_service.validate_strength("Str0ng!P@ssw0rd#2026")

        assert result["valid"] is True

    @pytest.mark.asyncio
    async def test_check_password_history(self, password_service, mock_session):
        """Test checking if password was used before."""
        with patch.object(password_service, 'get_password_history') as mock_history:
            mock_history.return_value = [
                {"hash": "old_hash_1"},
                {"hash": "old_hash_2"},
            ]

            was_used = await password_service.was_password_used(
                mock_session,
                user_id=1,
                new_password="NewPass123!"
            )

            assert isinstance(was_used, bool)


# =============================================================================
# SessionService Tests
# =============================================================================


class TestSessionService:
    """Test cases for SessionService."""

    @pytest.fixture
    def session_service(self):
        from app.domains.identity.services.session_service import SessionService
        return SessionService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_create_session(self, session_service, mock_session):
        """Test creating user session."""
        result = await session_service.create_session(
            mock_session,
            user_id=1,
            ip_address="10.0.0.1",
            user_agent="Mozilla/5.0"
        )

        assert "session_id" in result or "token" in result

    @pytest.mark.asyncio
    async def test_validate_session_valid(self, session_service, mock_session):
        """Test validating active session."""
        with patch.object(session_service, 'get_session') as mock_get:
            mock_get.return_value = MagicMock(
                expires_at=datetime.now(UTC) + timedelta(hours=1),
                is_active=True
            )

            is_valid = await session_service.validate_session(
                mock_session,
                session_id="abc123"
            )

            assert is_valid is True

    @pytest.mark.asyncio
    async def test_validate_session_expired(self, session_service, mock_session):
        """Test validating expired session."""
        with patch.object(session_service, 'get_session') as mock_get:
            mock_get.return_value = MagicMock(
                expires_at=datetime.now(UTC) - timedelta(hours=1),
                is_active=True
            )

            is_valid = await session_service.validate_session(
                mock_session,
                session_id="expired123"
            )

            assert is_valid is False

    @pytest.mark.asyncio
    async def test_terminate_session(self, session_service, mock_session):
        """Test terminating user session."""
        result = await session_service.terminate_session(
            mock_session,
            session_id="abc123"
        )

        assert result is True or result is None

    @pytest.mark.asyncio
    async def test_terminate_all_user_sessions(self, session_service, mock_session):
        """Test terminating all sessions for a user."""
        result = await session_service.terminate_all_sessions(
            mock_session,
            user_id=1
        )

        assert result is not None

    @pytest.mark.asyncio
    async def test_get_active_sessions(self, session_service, mock_session):
        """Test getting all active sessions for user."""
        with patch.object(session_service, 'list_sessions') as mock_list:
            mock_list.return_value = [
                MagicMock(session_id="s1", ip="10.0.0.1"),
                MagicMock(session_id="s2", ip="10.0.0.2"),
            ]

            sessions = await session_service.get_active_sessions(
                mock_session,
                user_id=1
            )

            assert len(sessions) == 2


# =============================================================================
# ImportService Tests
# =============================================================================


class TestImportService:
    """Test cases for ImportService (User Import)."""

    @pytest.fixture
    def import_service(self):
        from app.domains.identity.services.import_service import ImportService
        return ImportService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_import_users_from_csv(self, import_service, mock_session):
        """Test importing users from CSV file."""
        csv_content = b"username,email,role\nuser1,user1@test.com,user\nuser2,user2@test.com,admin"

        result = await import_service.import_from_csv(
            mock_session,
            file_content=csv_content
        )

        assert result["imported"] >= 0
        assert "errors" in result

    @pytest.mark.asyncio
    async def test_import_users_duplicate_handling(self, import_service, mock_session):
        """Test handling duplicate users during import."""
        csv_content = b"username,email,role\nexisting_user,existing@test.com,user"

        with patch.object(import_service, 'user_exists') as mock_exists:
            mock_exists.return_value = True

            result = await import_service.import_from_csv(
                mock_session,
                file_content=csv_content,
                skip_duplicates=True
            )

            assert result["skipped"] == 1 or result["imported"] == 0

    @pytest.mark.asyncio
    async def test_import_validate_email_format(self, import_service, mock_session):
        """Test validation of email format during import."""
        csv_content = b"username,email,role\nuser1,invalid-email,user"

        result = await import_service.import_from_csv(
            mock_session,
            file_content=csv_content
        )

        assert len(result.get("errors", [])) > 0

    @pytest.mark.asyncio
    async def test_import_dry_run(self, import_service, mock_session):
        """Test import dry run (validate without committing)."""
        csv_content = b"username,email,role\nuser1,user1@test.com,user"

        result = await import_service.import_from_csv(
            mock_session,
            file_content=csv_content,
            dry_run=True
        )

        assert result.get("dry_run") is True
        assert result["validated"] >= 0
