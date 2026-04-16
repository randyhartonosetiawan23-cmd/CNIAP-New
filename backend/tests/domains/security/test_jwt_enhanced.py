from datetime import UTC, datetime, timedelta
from unittest.mock import ANY, AsyncMock

import pytest
from app.security.jwt_enhanced import (
    SecureSessionBinding,
    TokenRotationService,
    generate_fingerprint,
    log_security_event,
    validate_fingerprint,
)


class TestJWTFingerprint:
    def test_fingerprint_generation_stability(self):
        fp1 = generate_fingerprint("Mozilla/5.0", "192.168.1.1", "extra")
        fp2 = generate_fingerprint("Mozilla/5.0", "192.168.1.1", "extra")
        assert fp1 == fp2
        assert len(fp1) == 32  # SHA256 truncated

    def test_fingerprint_change_detection(self):
        fp_original = generate_fingerprint("Mozilla/5.0", "1.1.1.1")

        # Change IP
        assert not validate_fingerprint(fp_original, "Mozilla/5.0", "1.1.1.2")
        # Change UA
        assert not validate_fingerprint(fp_original, "Chrome/90", "1.1.1.1")


class TestTokenRotationService:
    @pytest.fixture
    def mock_redis(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_record_token_use_fresh(self, mock_redis):
        # Arrange
        service = TokenRotationService(redis_client=mock_redis)
        mock_redis.get.return_value = None

        # Act
        result = await service.record_token_use("jti-123", "user-1")

        # Assert
        assert result is True
        mock_redis.setex.assert_called_once()
        # Ensure key format
        args, _ = mock_redis.setex.call_args
        assert args[0] == "token_used:jti-123"

    @pytest.mark.asyncio
    async def test_record_token_use_reuse_detected(self, mock_redis):
        # Arrange
        service = TokenRotationService(redis_client=mock_redis)
        mock_redis.get.return_value = "used"

        # Act
        result = await service.record_token_use("jti-123", "user-1")

        # Assert
        assert result is False
        # Reuse should trigger revocation
        # Check that revoke_all_user_tokens was called
        # The key for revocation is user_revoked:user-1
        # verify setex called for revocation
        mock_redis.setex.assert_any_call("user_revoked:user-1", ANY, ANY)

    @pytest.mark.asyncio
    async def test_is_user_revoked_true(self, mock_redis):
        # Arrange
        service = TokenRotationService(redis_client=mock_redis)

        # User revoked at T=100
        revocation_time = datetime(2030, 1, 1, 12, 0, 0, tzinfo=UTC)
        mock_redis.get.return_value = revocation_time.isoformat().encode()

        # Token issued at T=90 (Before revocation)
        token_issued_at = revocation_time - timedelta(minutes=10)

        # Act
        is_revoked = await service.is_user_revoked("user-1", token_issued_at)

        # Assert
        assert is_revoked is True

    @pytest.mark.asyncio
    async def test_is_user_revoked_false(self, mock_redis):
        # Arrange
        service = TokenRotationService(redis_client=mock_redis)

        # User revoked at T=100
        revocation_time = datetime(2030, 1, 1, 12, 0, 0, tzinfo=UTC)
        mock_redis.get.return_value = revocation_time.isoformat().encode()

        # Token issued at T=110 (After revocation) - Should be valid (new login)
        token_issued_at = revocation_time + timedelta(minutes=10)

        # Act
        is_revoked = await service.is_user_revoked("user-1", token_issued_at)

        # Assert
        assert is_revoked is False


class TestSecureSessionBinding:
    def test_validate_session_context_strict(self):
        # Arrange
        sid = "sess-1"
        ua = "Chrome"
        ip = "10.0.0.1"
        stored_hash = SecureSessionBinding.create_session_hash(sid, ua, ip)

        # Act & Assert
        # Valid
        assert SecureSessionBinding.validate_session_context(
            stored_hash,
            sid,
            ua,
            ip,
            strict_ip=True,
        )
        # Invalid IP
        assert not SecureSessionBinding.validate_session_context(
            stored_hash,
            sid,
            ua,
            "10.0.0.2",
            strict_ip=True,
        )

    def test_validate_session_context_loose(self):
        # Arrange
        sid = "sess-1"
        ua = "MobileApp"
        ip = "10.0.0.1"
        stored_hash = SecureSessionBinding.create_session_hash(sid, ua, ip)

        # Act & Assert
        # Loose mode ignores IP mismatch
        assert SecureSessionBinding.validate_session_context(
            stored_hash,
            sid,
            ua,
            "10.0.0.99",
            strict_ip=False,
        )
        # But UA must match
        assert not SecureSessionBinding.validate_session_context(
            stored_hash,
            sid,
            "DifferentApp",
            "10.0.0.1",
            strict_ip=False,
        )


@pytest.mark.asyncio
async def test_log_security_event():
    # Arrange
    mock_session = AsyncMock()

    # Act
    await log_security_event(
        mock_session,
        "login_failed",
        "user-1",
        "127.0.0.1",
        "bot",
        {"reason": "bad_password"},
        success=False,
    )

    # Assert
    mock_session.add.assert_called_once()
    limit_args = mock_session.add.call_args[0][0]
    assert limit_args.action == "security.login_failed"
    assert limit_args.severity == "warning"
    mock_session.commit.assert_awaited_once()
