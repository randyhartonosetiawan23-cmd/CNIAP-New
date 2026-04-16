from pydantic import BaseModel, Field


class MFASetupResponse(BaseModel):
    secret: str = Field(..., description="Base32 Secret Key")
    qr_uri: str = Field(..., description="otpauth:// URI for QR Code generation")


class MFAEnableRequest(BaseModel):
    otp_code: str = Field(..., min_length=6, max_length=6, description="Code from App")
    secret: str = Field(..., description="The secret key being confirmed (stateless)")


class MFADisableRequest(BaseModel):
    """
    Request to disable MFA.

    [SECURITY] Requires verification via TOTP or recovery code to prevent
    unauthorized MFA removal if session is compromised.
    """

    verification_code: str = Field(
        ...,
        min_length=6,
        max_length=10,
        description="TOTP code (6 digits) OR recovery code (xxxx-xxxx format)",
    )


class MFARecoveryCodesResponse(BaseModel):
    recovery_codes: list[str] = Field(
        ...,
        description="List of plaintext recovery codes. Shown ONLY ONCE.",
    )
    message: str = "Please save these codes safely. They will not be shown again."
