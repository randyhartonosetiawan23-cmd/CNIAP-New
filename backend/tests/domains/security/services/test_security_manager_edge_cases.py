"""
Additional tests for 100% coverage of app/security/manager.py

These tests target the remaining uncovered lines:
- Exception handling in password verification (lines 65-67)
- Empty subject validation (line 178)
- Unknown error handling in token decode (lines 267-269)
- Branch coverage for JWT audience configuration
"""

from unittest.mock import patch
from uuid import UUID

import pytest
from app.security.manager import (
    TokenGenerationError,
    TokenUnknownError,
    create_access_token,
    decode_token,
    verify_password,
)


class TestPasswordVerificationEdgeCases:
    """Test edge cases in password verification."""

    def test_verify_password_with_exception(self):
        """Test password verification when pwdlib raises exception."""
        plain_password = "test123"
        # Use intentionally malformed hash that will cause pwdlib to raise exception
        malformed_hash = "not_a_valid_argon2_hash"

        # Should return False instead of raising exception
        result = verify_password(plain_password, malformed_hash)
        assert result is False

    @patch("app.security.manager.password_hash.verify")
    def test_verify_password_exception_handling(self, mock_verify):
        """Test exception handling in verify_password."""
        # Simulate exception in pwdlib
        mock_verify.side_effect = Exception("Simulated hash verification error")

        result = verify_password("password", "hash")
        assert result is False


class TestTokenCreationEdgeCases:
    """Test edge cases in token creation."""

    def test_create_token_with_empty_subject_string(self):
        """Test token creation fails with empty string subject."""
        with pytest.raises(TokenGenerationError):
            create_access_token(subject="")

    def test_create_token_with_none_subject(self):
        """Test token creation fails with None subject."""
        with pytest.raises(TokenGenerationError):
            create_access_token(subject=None)  # type: ignore

    def test_create_token_with_zero_integer_subject(self):
        """Test token creation fails with 0 integer subject (falsy but valid)."""
        # 0 is falsy but should raise error as it evaluates to False in if not subject
        with pytest.raises(TokenGenerationError):
            create_access_token(subject=0)  # type: ignore


class TestTokenDecodeEdgeCases:
    """Test edge cases in token decoding."""

    @patch("app.security.manager.jwt.decode")
    def test_decode_token_unknown_error(self, mock_decode):
        """Test unknown error handling in decode_token."""
        # Simulate an unexpected exception (not ExpiredSignatureError or InvalidTokenError)
        mock_decode.side_effect = RuntimeError("Unexpected error")

        token = create_access_token(
            subject=UUID("12345678-1234-5678-1234-567812345678"),
        )

        with pytest.raises(TokenUnknownError):
            decode_token(token)

    @patch("app.security.manager.jwt.decode")
    def test_decode_token_generic_exception(self, mock_decode):
        """Test generic exception converts to TokenUnknownError."""
        # Simulate various unexpected exceptions
        exceptions = [
            KeyError("missing key"),
            ValueError("invalid value"),
            TypeError("type error"),
            AttributeError("attribute error"),
        ]

        token = create_access_token(
            subject=UUID("12345678-1234-5678-1234-567812345678"),
        )

        for exc in exceptions:
            mock_decode.side_effect = exc
            with pytest.raises(TokenUnknownError):
                decode_token(token)


class TestJWTAudienceBranchCoverage:
    """Test JWT audience configuration branches."""

    @patch("app.security.manager.JWT_AUDIENCE", None)
    def test_create_token_without_audience(self):
        """Test token creation when JWT_AUDIENCE is None."""
        import jwt as pyjwt

        user_id = UUID("12345678-1234-5678-1234-567812345678")
        token = create_access_token(subject=user_id)

        # Decode without verification to check claims
        payload = pyjwt.decode(token, options={"verify_signature": False})

        # Audience should not be in claims
        assert "aud" not in payload or payload.get("aud") is None

    @patch("app.security.manager.JWT_AUDIENCE", "test-audience")
    def test_create_token_with_custom_audience(self):
        """Test token creation with custom audience."""
        import jwt as pyjwt

        user_id = UUID("12345678-1234-5678-1234-567812345678")
        token = create_access_token(subject=user_id)

        # Decode without verification to check claims
        payload = pyjwt.decode(token, options={"verify_signature": False})

        # Audience should be present
        assert payload.get("aud") == "test-audience"


class TestExtraClaimsFiltering:
    """Test extra claims filtering in token creation."""

    def test_create_token_with_reserved_claim_in_extra(self):
        """Test that reserved claims in extra_claims are filtered out."""
        user_id = UUID("12345678-1234-5678-1234-567812345678")

        # Try to override reserved claims
        extra_claims = {
            "sub": "hacker",  # Reserved - should be ignored
            "exp": 999999,  # Reserved - should be ignored
            "custom": "allowed",  # Not reserved - should be included
        }

        token = create_access_token(subject=user_id, extra_claims=extra_claims)
        payload = decode_token(token)

        # Reserved claims should not be overridden
        assert payload["sub"] == str(user_id), "Subject should not be overrideable"
        assert payload["exp"] != 999999, "Expiration should not be overrideable"

        # Custom claim should be present
        assert payload["custom"] == "allowed"
