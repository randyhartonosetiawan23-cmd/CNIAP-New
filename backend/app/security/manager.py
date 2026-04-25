"""
Security Module - CNIAP Enterprise v0.9
Standard: OWASP ASVS Level 2, NIST 800-63B
Refactored for Ruff Compliance (ANN101, F821, S105) & Strict Typing
"""

from __future__ import annotations  # [FIX F821] Required at first line for forward refs

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Any, Literal
from uuid import UUID, uuid4

import jwt
from jwt import ExpiredSignatureError, InvalidTokenError
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from structlog import get_logger

from app.core.config import settings

logger = get_logger("app.security")

# ==============================================================================
# 0. CONSTANTS & TYPE DEFINITIONS
# ==============================================================================
KIND_ACCESS = "access"
KIND_REFRESH = "refresh"

# Type Alias for scope validation
TokenType = Literal["access", "refresh"]

# [FIX ANN401] Replace Any with Union of valid types for User ID
SubjectType = str | int | UUID

# ==============================================================================
# 1. CRYPTOGRAPHY CONFIGURATION
# ==============================================================================

# [AU-0001] Credential Policy (Argon2id)
# Migrated to pwdlib (Dec 2026)
# [OWASP ASVS L2] Balanced parameters for security + performance
# Optimized Jan 2026: OWASP recommended values
password_hash = PasswordHash(
    (
        Argon2Hasher(
            time_cost=2,  # OWASP recommended (was: 1 = too fast, 3 = too slow)
            memory_cost=19456,  # 19MB - OWASP ASVS Level 2 (was: 16384)
            parallelism=2,  # Reduced thread overhead (was: 1)
        ),
    ),
)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verify login password.
    Uses constant-time comparison to prevent timing attacks.
    """
    if not plain_password or not hashed_password:
        return False

    try:
        return password_hash.verify(plain_password, hashed_password)
    except Exception:
        logger.exception("security.hash_verify_failed")
        return False


def get_password_hash(password: str) -> str:
    """Generate Argon2id password hash."""
    return password_hash.hash(password)


def get_radius_nt_hash(password: str) -> str:
    """
    [FREERADIUS] Generate NT-Hash (MD4) for MSCHAPv2 authentication.
    Returns Hex String compatible with 'NT-Password' attribute.

    NT-Hash = MD4(UTF-16LE encoded password)

    Note: MD4 is disabled in OpenSSL 3.x by default. This function
    implements a fallback to pure Python MD4 implementation
    when hashlib.md4 is unavailable.
    """
    # Encode password as UTF-16LE (Little Endian) as per NT-Hash specification
    password_utf16le = password.encode("utf-16-le")

    try:
        # Try to use hashlib's MD4 (faster, native implementation)
        md4_hash = hashlib.new("md4", password_utf16le, usedforsecurity=False)
        return md4_hash.hexdigest().upper()
    except ValueError, AttributeError:
        # Fallback to pure Python MD4 for OpenSSL 3.x compatibility
        # MD4 is considered legacy but still required for RADIUS MSCHAPv2
        from app.security._md4_compat import md4

        md4_hash = md4(password_utf16le)
        return md4_hash.hexdigest().upper()


def password_hash_needs_upgrade(hashed_password: str) -> bool:
    """Check if hash needs migration to newer algorithm."""
    # pwdlib handles this by checking if the hash algorithm matches the default
    return False  # pwdlib migration logic is different, disabling auto-upgrade for now to ensure stability


# ==============================================================================
# 2. EXCEPTION HIERARCHY
# ==============================================================================


class TokenError(Exception):
    """Base exception for Token issues."""


class TokenGenerationError(TokenError):
    """Error during token creation (e.g., encoding failure)."""

    # [FIX ANN101] Explicit self type (Safe now due to __future__ annotations)
    def __init__(self: TokenGenerationError) -> None:
        super().__init__("Failed to generate token")


class TokenExpiredError(TokenError):
    """Token valid signature but expired."""

    def __init__(self: TokenExpiredError) -> None:
        super().__init__("Token has expired")


class TokenInvalidError(TokenError):
    """Token signature or claims invalid (Generic)."""

    def __init__(self: TokenInvalidError) -> None:
        super().__init__("Invalid token signature or claims")


class TokenTypeError(TokenError):
    """Error for token type mismatch (Access vs Refresh)."""

    def __init__(self: TokenTypeError, expected: str) -> None:
        super().__init__(f"Invalid token type. Expected {expected}")


class TokenUnknownError(TokenError):
    """Unknown error during token validation."""

    def __init__(self: TokenUnknownError) -> None:
        super().__init__("Could not validate token")


# ==============================================================================
# 3. TOKEN MANAGEMENT (JWT)
# ==============================================================================

# JWT_ALGORITHM = settings.ALGORITHM  # Removed redundancy
JWT_ISSUER = getattr(settings, "JWT_ISSUER", "campus-nms")
JWT_AUDIENCE = getattr(settings, "JWT_AUDIENCE", "nms-frontend")
JWT_LEEWAY = getattr(settings, "JWT_LEEWAY_SECONDS", 30)


def _get_secret_key() -> str:
    """Safe helper to retrieve Secret Key from Pydantic SecretStr."""
    return settings.SECRET_KEY.get_secret_value()


def _create_token(
    subject: SubjectType,
    kind: TokenType,
    expires_delta: timedelta,
    extra_claims: dict[str, Any] | None = None,
    jti: str | None = None,
) -> str:
    """Internal factory pembuatan token standar OWASP."""
    if not subject:
        raise TokenGenerationError

    now = datetime.now(UTC)
    expire = now + expires_delta

    claims = {
        "sub": str(subject),
        "type": kind,
        "iat": now,
        "nbf": now,
        "exp": expire,
        "iss": JWT_ISSUER,
        "jti": jti or uuid4().hex,  # Use provided jti or generate new
    }

    if JWT_AUDIENCE:
        claims["aud"] = JWT_AUDIENCE

    if extra_claims:
        reserved = {"sub", "type", "iat", "nbf", "exp", "iss", "jti", "aud"}
        for k, v in extra_claims.items():
            if k not in reserved:
                claims[k] = v

    try:
        encoded_jwt = jwt.encode(
            claims,
            _get_secret_key(),
            algorithm=settings.ALGORITHM,
        )
    except Exception as e:
        logger.critical("security.jwt_encode_failed", error=str(e))
        raise TokenGenerationError from e

    return encoded_jwt


def create_access_token(
    subject: SubjectType,
    expires_delta: timedelta | None = None,
    extra_claims: dict[str, Any] | None = None,
    jti: str | None = None,
) -> str:
    """Create short-lived 'Access Token'."""
    return _create_token(
        subject=subject,
        kind=KIND_ACCESS,
        expires_delta=expires_delta
        or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        extra_claims=extra_claims,
        jti=jti,
    )


def create_refresh_token(
    subject: SubjectType,
    expires_delta: timedelta | None = None,
) -> str:
    """Create long-lived 'Refresh Token'."""
    return _create_token(
        subject=subject,
        kind=KIND_REFRESH,
        expires_delta=expires_delta
        or timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        extra_claims={"scope": "refresh_only"},
    )


def decode_token(token: str, verify_type: TokenType | None = None) -> dict[str, Any]:
    """Validate & Decode JWT with strict type checking."""
    decode_kwargs: dict[str, Any] = {
        "algorithms": [settings.ALGORITHM],
        "leeway": JWT_LEEWAY,
        "issuer": JWT_ISSUER,
        "audience": JWT_AUDIENCE,
        "options": {
            "require": ["exp", "iat", "sub", "type", "jti"],
            "verify_exp": True,
            "verify_iss": True,
            "verify_aud": bool(JWT_AUDIENCE),
        },
    }

    try:
        payload: dict[str, Any] = jwt.decode(token, _get_secret_key(), **decode_kwargs)
    except ExpiredSignatureError as exc:
        logger.warning("security.jwt_expired", error=str(exc))
        raise TokenExpiredError from exc
    except InvalidTokenError as exc:
        # [DEBUG] Log more details about why it's invalid
        logger.warning(
            "security.jwt_invalid",
            error=str(exc),
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            algorithm=settings.ALGORITHM,
        )
        raise TokenInvalidError from exc
    except Exception as exc:
        logger.warning("security.jwt_decode_unknown_error", error=str(exc), type=type(exc).__name__)
        raise TokenUnknownError from exc

    # [ZERO TRUST] Validasi Tipe Token Eksplisit
    if verify_type and payload.get("type") != verify_type:
        raise TokenTypeError(verify_type)

    return payload


def get_subject_from_token(token: str) -> str:
    """Helper ekstraksi Subject tanpa validasi tipe ketat."""
    payload = decode_token(token)
    return str(payload["sub"])
