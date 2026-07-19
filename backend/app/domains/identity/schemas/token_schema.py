"""[SECURITY] Token Schemas - CNIAP Enterprise v0.9
[OWASP ASVS V3.5] Token-based session management.
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class Token(BaseModel):
    """[SECURITY] OAuth2-style token response.
    Returned after successful authentication.
    """

    access_token: str = Field(..., description="JWT access token.")
    token_type: str = Field(
        default="bearer",
        description="Token type (always 'bearer').",
    )
    expires_in: int = Field(
        default=3600,
        description="Token validity in seconds.",
    )
    refresh_token: str | None = Field(
        default=None,
        description="Optional refresh token for token renewal.",
    )


class TokenPayload(BaseModel):
    """[SECURITY] Decoded JWT claims.
    Used internally for authorization checks.

    [OWASP ASVS V3.5.2] JWT must contain:
    - sub: Subject (user identifier)
    - exp: Expiration time
    - iat: Issued at time
    - jti: Unique token ID (for revocation)
    """

    model_config = ConfigDict(extra="ignore")

    sub: str | None = Field(
        default=None,
        description="Subject (user public_id as UUID).",
    )
    exp: datetime | None = Field(default=None, description="Expiration timestamp.")
    iat: datetime | None = Field(default=None, description="Issued at timestamp.")
    jti: str | None = Field(default=None, description="JWT ID for session tracking.")

    # [ZERO-TRUST] Additional claims for enhanced security
    token_version: int | None = Field(
        default=None,
        description="User's token version (for global invalidation).",
    )
    role_slug: str | None = Field(
        default=None,
        description="Role identifier at time of token issue.",
    )
    mfa_verified: bool = Field(
        default=False,
        description="Whether MFA was completed for this session.",
    )


class RefreshTokenRequest(BaseModel):
    """[SECURITY] Request payload for token refresh."""

    model_config = ConfigDict(extra="forbid")

    refresh_token: str = Field(..., description="Valid refresh token.")
