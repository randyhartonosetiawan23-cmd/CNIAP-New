from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    """
    [SECURITY] Login Request Payload (JSON).
    Standardizes login input for API consumers (Frontend/Mobile).
    """

    username: str = Field(..., description="Email or Username")
    password: str = Field(..., description="Plaintext password")
    otp_code: str | None = Field(
        default=None, description="6-digit TOTP code (if MFA enabled)"
    )


class MFAResponse(BaseModel):
    """
    [SECURITY] MFA Challenge Response.
    Returned when user credentials are valid but MFA is required.
    """

    mfa_required: Literal[True] = Field(
        True, description="Flag indicating 2nd factor needed"
    )
    mfa_type: str = Field("totp", description="Type of MFA required (totp, email, etc)")
    session_token: str | None = Field(
        default=None,
        description="Temporary token to bind next step (optional/stateless)",
    )
