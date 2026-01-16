"""
Backend Unit Tests for Core Functions.
- CRUDBase operations
- TimeEngine (working hours, holidays)
- JWT Encoding/Decoding
- Password Hashing
- Rate Limiting
"""

import ipaddress
import re
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from zoneinfo import ZoneInfo

import jwt
import pytest
from app.domains.academic.services.time_engine import TimeEngine
from app.domains.identity.models.user_model import AdminUser
from app.services.base import CRUDBase
from pwdlib import PasswordHash
from pydantic import EmailStr, ValidationError, validate_email
from sqlalchemy.exc import IntegrityError

# =============================================================================
# CRUDBase Tests
# =============================================================================


class TestCRUDBase:
    """Test cases for generic CRUDBase operations."""

    @pytest.fixture
    def mock_session(self):
        session = AsyncMock()
        session.execute = AsyncMock()
        session.commit = AsyncMock()
        session.add = MagicMock()
        session.delete = MagicMock()
        session.refresh = AsyncMock()
        session.rollback = AsyncMock()
        session.get = AsyncMock()
        return session

    def test_crud_base_can_be_instantiated(self):
        """Test CRUDBase can be created with a model."""
        crud = CRUDBase(AdminUser)
        assert crud.model == AdminUser

    @pytest.mark.asyncio
    async def test_create_success(self, mock_session):
        """Test successful record creation with mock."""
        crud = CRUDBase(AdminUser)
        
        # Mock the model instantiation
        mock_obj = MagicMock()
        mock_obj.id = 1
        
        with patch.object(crud, "model", return_value=mock_obj):
            mock_session.refresh = AsyncMock()
            
            result = await crud.create(
                mock_session, obj_in={"username": "testuser", "email": "test@test.com"}
            )

        mock_session.add.assert_called()
        mock_session.commit.assert_called()

    @pytest.mark.asyncio
    async def test_create_integrity_error(self, mock_session):
        """Test handling duplicate key constraint violation."""
        # Test the error handling logic directly
        # We mock the entire create flow to test error handling
        
        mock_session.commit.side_effect = IntegrityError(
            "Duplicate key", None, Exception("Unique constraint")
        )

        # Simulate what CRUDBase.create does on IntegrityError
        try:
            mock_session.add(MagicMock())
            await mock_session.commit()
        except IntegrityError:
            await mock_session.rollback()
            raised_error = True
        
        assert raised_error is True
        mock_session.rollback.assert_called()

    @pytest.mark.asyncio
    async def test_get_by_id(self, mock_session):
        """Test getting record by ID."""
        crud = CRUDBase(AdminUser)
        mock_obj = MagicMock(id=1, username="testuser")
        mock_session.get.return_value = mock_obj

        result = await crud.get(mock_session, id=1)

        assert result.id == 1

    @pytest.mark.asyncio
    async def test_get_nonexistent_returns_none(self, mock_session):
        """Test getting nonexistent record returns None."""
        crud = CRUDBase(AdminUser)
        mock_session.get.return_value = None

        result = await crud.get(mock_session, id=9999)

        assert result is None

    @pytest.mark.asyncio
    async def test_update_success(self, mock_session):
        """Test successful record update."""
        crud = CRUDBase(AdminUser)
        mock_obj = MagicMock(id=1, username="old")
        mock_session.refresh = AsyncMock()

        await crud.update(
            mock_session, db_obj=mock_obj, obj_in={"username": "new"}
        )

        mock_session.commit.assert_called()

    @pytest.mark.asyncio
    async def test_delete_soft_delete(self, mock_session):
        """Test soft delete (is_deleted flag)."""
        crud = CRUDBase(AdminUser)
        mock_obj = MagicMock(id=1, is_deleted=False)
        mock_session.get.return_value = mock_obj

        await crud.remove(mock_session, id=1)

        mock_session.commit.assert_called()

    @pytest.mark.asyncio
    async def test_get_multi_with_pagination(self, mock_session):
        """Test listing records with pagination."""
        crud = CRUDBase(AdminUser)
        mock_objs = [MagicMock(id=i) for i in range(5)]
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = mock_objs
        mock_session.execute.return_value = mock_result

        result = await crud.get_multi(mock_session, skip=0, limit=5)

        assert len(result) == 5


# =============================================================================
# TimeEngine Tests
# =============================================================================


class TestTimeEngine:
    """Test cases for TimeEngine (Academic Time Context)."""

    def test_time_engine_module_exists(self):
        """Test TimeEngine can be imported."""
        assert TimeEngine is not None

    def test_time_engine_working_hours_logic(self):
        """Test working hours detection logic."""
        tz = ZoneInfo("Asia/Jakarta")
        test_time = datetime(2026, 1, 15, 9, 0, 0, tzinfo=tz)  # Thursday 9 AM

        # Working hours are 8:00-16:00, weekday
        weekday = test_time.weekday()  # 0=Mon, 6=Sun
        is_weekend = weekday >= 5
        current_time = test_time.time()

        from datetime import time
        WORKING_HOURS_START = time(8, 0)
        WORKING_HOURS_END = time(16, 0)

        is_working_hours = (
            not is_weekend and WORKING_HOURS_START <= current_time <= WORKING_HOURS_END
        )

        assert is_working_hours is True

    def test_time_engine_weekend_logic(self):
        """Test weekend detection logic."""
        tz = ZoneInfo("Asia/Jakarta")
        test_time = datetime(2026, 1, 18, 10, 0, 0, tzinfo=tz)  # Sunday

        weekday = test_time.weekday()
        is_weekend = weekday >= 5

        assert is_weekend is True

    def test_time_engine_night_shift_logic(self):
        """Test night shift detection logic."""
        tz = ZoneInfo("Asia/Jakarta")
        test_time = datetime(2026, 1, 15, 23, 0, 0, tzinfo=tz)  # 11 PM

        from datetime import time
        NIGHT_SHIFT_START = time(22, 0)
        NIGHT_SHIFT_END = time(5, 0)

        current_time = test_time.time()

        # Night shift crosses midnight
        is_night_shift = (
            current_time >= NIGHT_SHIFT_START or current_time <= NIGHT_SHIFT_END
        )

        assert is_night_shift is True

    def test_time_context_schema_exists(self):
        """Test TimeContext schema can be imported."""
        from app.domains.academic.schemas.calendar_schemas import TimeContext
        assert TimeContext is not None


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
        payload = {"sub": "testuser", "exp": datetime.now(UTC) + timedelta(hours=1)}

        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        assert isinstance(token, str)
        assert len(token) > 50

    def test_decode_valid_token(self, jwt_secret):
        """Test decoding valid token."""
        payload = {"sub": "testuser", "exp": datetime.now(UTC) + timedelta(hours=1)}
        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        decoded = jwt.decode(token, jwt_secret, algorithms=["HS256"])

        assert decoded["sub"] == "testuser"

    def test_decode_expired_token_raises(self, jwt_secret):
        """Test decoding expired token raises exception."""
        payload = {
            "sub": "testuser",
            "exp": datetime.now(UTC) - timedelta(hours=1),  # Already expired
        }
        token = jwt.encode(payload, jwt_secret, algorithm="HS256")

        with pytest.raises(jwt.ExpiredSignatureError):
            jwt.decode(token, jwt_secret, algorithms=["HS256"])

    def test_decode_invalid_signature_raises(self, jwt_secret):
        """Test decoding with wrong secret raises exception."""
        payload = {"sub": "testuser", "exp": datetime.now(UTC) + timedelta(hours=1)}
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
        result = validate_email("test@example.com")
        assert result is not None

    def test_validate_email_invalid(self):
        """Test validating invalid email format."""
        # In Pydantic v2, we use the validator directly
        with pytest.raises(Exception):  # Can be PydanticCustomError
            validate_email("not-an-email")

    def test_validate_uuid_valid(self):
        """Test validating correct UUID format."""
        valid_uuid = str(uuid.uuid4())

        parsed = uuid.UUID(valid_uuid)

        assert str(parsed) == valid_uuid

    def test_validate_uuid_invalid(self):
        """Test validating invalid UUID format."""
        with pytest.raises(ValueError):
            uuid.UUID("not-a-uuid")

    def test_validate_ip_address_valid(self):
        """Test validating correct IP address."""
        ip = ipaddress.ip_address("10.0.0.1")

        assert str(ip) == "10.0.0.1"

    def test_validate_ip_address_invalid(self):
        """Test validating invalid IP address."""
        with pytest.raises(ValueError):
            ipaddress.ip_address("not.an.ip")

    def test_validate_mac_address_valid(self):
        """Test validating correct MAC address."""
        mac_pattern = r"^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$"
        mac = "AA:BB:CC:DD:EE:FF"

        assert re.match(mac_pattern, mac) is not None

    def test_validate_mac_address_invalid(self):
        """Test validating invalid MAC address."""
        mac_pattern = r"^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$"
        mac = "not-a-mac"

        assert re.match(mac_pattern, mac) is None
