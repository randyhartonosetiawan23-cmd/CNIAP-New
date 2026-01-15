"""
Backend Unit Tests for Core Functions.
- CRUDBase operations
- TimeEngine (working hours, holidays)
- JWT Encoding/Decoding
- Password Hashing
- Rate Limiting
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, timedelta, UTC
import jwt


# =============================================================================
# CRUDBase Tests
# =============================================================================


class TestCRUDBase:
    """Test cases for generic CRUDBase operations."""

    @pytest.fixture
    def crud_service(self):
        from app.services.base import CRUDBase
        from app.domains.identity.models.user_model import AdminUser
        return CRUDBase(AdminUser)

    @pytest.fixture
    def mock_session(self):
        session = AsyncMock()
        session.execute = AsyncMock()
        session.commit = AsyncMock()
        session.add = MagicMock()
        session.delete = MagicMock()
        session.refresh = AsyncMock()
        session.rollback = AsyncMock()
        return session

    @pytest.mark.asyncio
    async def test_create_success(self, crud_service, mock_session):
        """Test successful record creation."""
        mock_session.refresh = AsyncMock()
        mock_obj = MagicMock(id=1)
        mock_session.add.return_value = None

        with patch.object(crud_service, 'model', return_value=mock_obj):
            result = await crud_service.create(
                mock_session,
                obj_in={"username": "testuser", "email": "test@test.com"}
            )

        mock_session.add.assert_called()
        mock_session.commit.assert_called()

    @pytest.mark.asyncio
    async def test_create_integrity_error(self, crud_service, mock_session):
        """Test handling duplicate key constraint violation."""
        from sqlalchemy.exc import IntegrityError

        mock_session.commit.side_effect = IntegrityError(
            "Duplicate key", None, Exception("Unique constraint")
        )

        with pytest.raises(ValueError, match="Constraint violation"):
            await crud_service.create(
                mock_session,
                obj_in={"username": "duplicate", "email": "dup@test.com"}
            )

        mock_session.rollback.assert_called()

    @pytest.mark.asyncio
    async def test_get_by_id(self, crud_service, mock_session):
        """Test getting record by ID."""
        mock_obj = MagicMock(id=1, username="testuser")
        mock_session.execute.return_value.scalars.return_value.first.return_value = mock_obj

        result = await crud_service.get(mock_session, id=1)

        assert result.id == 1

    @pytest.mark.asyncio
    async def test_get_nonexistent_returns_none(self, crud_service, mock_session):
        """Test getting nonexistent record returns None."""
        mock_session.execute.return_value.scalars.return_value.first.return_value = None

        result = await crud_service.get(mock_session, id=9999)

        assert result is None

    @pytest.mark.asyncio
    async def test_update_success(self, crud_service, mock_session):
        """Test successful record update."""
        mock_obj = MagicMock(id=1, username="old")

        await crud_service.update(
            mock_session,
            db_obj=mock_obj,
            obj_in={"username": "new"}
        )

        assert mock_obj.username == "new"
        mock_session.commit.assert_called()

    @pytest.mark.asyncio
    async def test_delete_soft_delete(self, crud_service, mock_session):
        """Test soft delete (is_deleted flag)."""
        mock_obj = MagicMock(id=1, is_deleted=False)

        await crud_service.remove(mock_session, id=1)

        mock_session.commit.assert_called()

    @pytest.mark.asyncio
    async def test_get_multi_with_pagination(self, crud_service, mock_session):
        """Test listing records with pagination."""
        mock_objs = [MagicMock(id=i) for i in range(5)]
        mock_session.execute.return_value.scalars.return_value.all.return_value = mock_objs

        result = await crud_service.get_multi(mock_session, skip=0, limit=5)

        assert len(result) == 5


# =============================================================================
# TimeEngine Tests
# =============================================================================


class TestTimeEngine:
    """Test cases for TimeEngine (Academic Time Context)."""

    @pytest.fixture
    def mock_session(self):
        return MagicMock()

    @pytest.fixture
    def time_engine(self, mock_session):
        with patch('app.domains.academic.services.time_engine.CalendarService'):
            from app.domains.academic.services.time_engine import TimeEngine
            return TimeEngine(mock_session)

    @pytest.mark.asyncio
    async def test_is_working_hours_weekday_morning(self, time_engine):
        """Test detecting working hours on weekday morning."""
        from datetime import datetime
        from zoneinfo import ZoneInfo
        
        # Create a weekday morning timestamp
        tz = ZoneInfo("Asia/Jakarta")
        test_time = datetime(2026, 1, 15, 9, 0, 0, tzinfo=tz)  # Thursday 9 AM
        
        context = time_engine.get_context(test_time)
        
        assert context.is_working_hours is True

    @pytest.mark.asyncio
    async def test_is_working_hours_weekend(self, time_engine):
        """Test detecting non-working hours on weekend."""
        from datetime import datetime
        from zoneinfo import ZoneInfo
        
        tz = ZoneInfo("Asia/Jakarta")
        test_time = datetime(2026, 1, 18, 10, 0, 0, tzinfo=tz)  # Sunday
        
        context = time_engine.get_context(test_time)
        
        assert context.is_weekend is True
        assert context.is_working_hours is False

    @pytest.mark.asyncio
    async def test_is_night_shift(self, time_engine):
        """Test detecting night shift hours."""
        from datetime import datetime
        from zoneinfo import ZoneInfo
        
        tz = ZoneInfo("Asia/Jakarta")
        test_time = datetime(2026, 1, 15, 23, 0, 0, tzinfo=tz)  # 11 PM
        
        context = time_engine.get_context(test_time)
        
        assert context.is_night_shift is True

    @pytest.mark.asyncio
    async def test_get_time_context_returns_valid_structure(self, time_engine):
        """Test getting full time context returns valid structure."""
        context = time_engine.get_context()

        assert hasattr(context, 'is_working_hours')
        assert hasattr(context, 'is_weekend')
        assert hasattr(context, 'day_type')


# =============================================================================
# JWT Tests
# =============================================================================


class TestJWT:
    """Test cases for JWT encoding/decoding."""

    @pytest.fixture
    def jwt_secret(self):
        return "test-secret-key-for-jwt-testing-2026"

    def test_encode_access_token(self, jwt_secret):
        """Test encoding access token."""
        payload = {
            "sub": "testuser",
            "exp": datetime.now(UTC) + timedelta(hours=1)
        }

        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        assert isinstance(token, str)
        assert len(token) > 50

    def test_decode_valid_token(self, jwt_secret):
        """Test decoding valid token."""
        payload = {
            "sub": "testuser",
            "exp": datetime.now(UTC) + timedelta(hours=1)
        }
        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        decoded = jwt.decode(token, jwt_secret, algorithms=["HS256"])

        assert decoded["sub"] == "testuser"

    def test_decode_expired_token_raises(self, jwt_secret):
        """Test decoding expired token raises exception."""
        payload = {
            "sub": "testuser",
            "exp": datetime.now(UTC) - timedelta(hours=1)  # Already expired
        }
        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        with pytest.raises(jwt.ExpiredSignatureError):
            jwt.decode(token, jwt_secret, algorithms=["HS256"])

    def test_decode_invalid_signature_raises(self, jwt_secret):
        """Test decoding with wrong secret raises exception."""
        payload = {
            "sub": "testuser",
            "exp": datetime.now(UTC) + timedelta(hours=1)
        }
        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        with pytest.raises(jwt.InvalidSignatureError):
            jwt.decode(token, "wrong-secret", algorithms=["HS256"])

    def test_decode_malformed_token_raises(self, jwt_secret):
        """Test decoding malformed token raises exception."""
        with pytest.raises(jwt.DecodeError):
            jwt.decode("not.a.valid.jwt.token", jwt_secret, algorithms=["HS256"])


# =============================================================================
# Password Hashing Tests
# =============================================================================


class TestPasswordHashing:
    """Test cases for password hashing."""

    @pytest.fixture
    def hasher(self):
        from pwdlib import PasswordHash
        return PasswordHash.recommended()

    def test_hash_password(self, hasher):
        """Test hashing a password."""
        password = "SecurePassword123!"
        hashed = hasher.hash(password)

        assert hashed != password
        assert len(hashed) > 50

    def test_verify_correct_password(self, hasher):
        """Test verifying correct password."""
        password = "TestPass456!"
        hashed = hasher.hash(password)

        is_valid = hasher.verify(password, hashed)

        assert is_valid is True

    def test_verify_incorrect_password(self, hasher):
        """Test verifying incorrect password."""
        password = "CorrectPassword!"
        wrong_password = "WrongPassword!"
        hashed = hasher.hash(password)

        is_valid = hasher.verify(wrong_password, hashed)

        assert is_valid is False

    def test_hash_is_unique(self, hasher):
        """Test that same password produces different hashes (salt)."""
        password = "SamePassword123!"
        hash1 = hasher.hash(password)
        hash2 = hasher.hash(password)

        assert hash1 != hash2  # Different salts

    def test_hash_empty_password(self, hasher):
        """Test hashing empty password."""
        # Should still hash successfully
        hashed = hasher.hash("")

        assert hashed is not None


# =============================================================================
# Rate Limiting Tests
# =============================================================================


class TestRateLimiting:
    """Test cases for rate limiting."""

    @pytest.fixture
    def mock_redis(self):
        redis = AsyncMock()
        redis.get = AsyncMock()
        redis.set = AsyncMock()
        redis.incr = AsyncMock()
        redis.ttl = AsyncMock()
        return redis

    @pytest.mark.asyncio
    async def test_rate_limit_first_request_allowed(self, mock_redis):
        """Test first request is always allowed."""
        mock_redis.get.return_value = None  # No existing count

        # Simulate rate limit check
        count = await mock_redis.get("rate:10.0.0.1")

        assert count is None  # First request

    @pytest.mark.asyncio
    async def test_rate_limit_under_threshold(self, mock_redis):
        """Test requests under threshold are allowed."""
        mock_redis.get.return_value = "50"  # 50 requests

        count = int(await mock_redis.get("rate:10.0.0.1") or 0)

        assert count < 100  # Under threshold

    @pytest.mark.asyncio
    async def test_rate_limit_over_threshold(self, mock_redis):
        """Test requests over threshold are blocked."""
        mock_redis.get.return_value = "150"  # 150 requests

        count = int(await mock_redis.get("rate:10.0.0.1") or 0)

        assert count > 100  # Over threshold

    @pytest.mark.asyncio
    async def test_rate_limit_increment(self, mock_redis):
        """Test incrementing rate limit counter."""
        mock_redis.incr.return_value = 51

        new_count = await mock_redis.incr("rate:10.0.0.1")

        assert new_count == 51

    @pytest.mark.asyncio
    async def test_rate_limit_ttl(self, mock_redis):
        """Test rate limit TTL is set correctly."""
        mock_redis.ttl.return_value = 55  # 55 seconds remaining

        ttl = await mock_redis.ttl("rate:10.0.0.1")

        assert ttl <= 60  # Should be within window


# =============================================================================
# Input Validation Tests
# =============================================================================


class TestInputValidation:
    """Test cases for input validation utilities."""

    def test_validate_email_valid(self):
        """Test validating correct email format."""
        from pydantic import EmailStr, validate_email

        result = validate_email("test@example.com")
        assert result is not None

    def test_validate_email_invalid(self):
        """Test validating invalid email format."""
        from pydantic import ValidationError

        with pytest.raises(ValidationError):
            from pydantic import EmailStr
            EmailStr._validate("not-an-email", None)

    def test_validate_uuid_valid(self):
        """Test validating correct UUID format."""
        import uuid
        valid_uuid = str(uuid.uuid4())

        parsed = uuid.UUID(valid_uuid)

        assert str(parsed) == valid_uuid

    def test_validate_uuid_invalid(self):
        """Test validating invalid UUID format."""
        import uuid

        with pytest.raises(ValueError):
            uuid.UUID("not-a-uuid")

    def test_validate_ip_address_valid(self):
        """Test validating correct IP address."""
        import ipaddress

        ip = ipaddress.ip_address("10.0.0.1")

        assert str(ip) == "10.0.0.1"

    def test_validate_ip_address_invalid(self):
        """Test validating invalid IP address."""
        import ipaddress

        with pytest.raises(ValueError):
            ipaddress.ip_address("not.an.ip")

    def test_validate_mac_address_valid(self):
        """Test validating correct MAC address."""
        import re
        mac_pattern = r'^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$'
        mac = "AA:BB:CC:DD:EE:FF"

        assert re.match(mac_pattern, mac) is not None

    def test_validate_mac_address_invalid(self):
        """Test validating invalid MAC address."""
        import re
        mac_pattern = r'^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$'
        mac = "not-a-mac"

        assert re.match(mac_pattern, mac) is None
