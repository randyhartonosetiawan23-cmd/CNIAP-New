from __future__ import annotations

import secrets

import pyotp
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.domains.identity.models.user_model import AdminUser
from app.security import manager as security

logger = get_logger("service.mfa")


class MfaService:
    """
    Secure Service for MFA Enrollment and Management.
    """

    def generate_secret(self) -> str:
        """Generate a random Base32 secret for TOTP."""
        return pyotp.random_base32()

    def get_provisioning_uri(self, user: AdminUser, secret: str) -> str:
        """
        Generate the otpauth:// URI for QR Codes.
        Issuer: CNIAP
        """
        return pyotp.totp.TOTP(secret).provisioning_uri(
            name=user.email, issuer_name="CNIAP"
        )

    async def enable_mfa(
        self, session: AsyncSession, user: AdminUser, secret: str, otp_code: str
    ) -> bool:
        """
        Verify OTP code against the NEW secret.
        If valid, enable MFA and save secret.
        """
        totp = pyotp.TOTP(secret)
        if not totp.verify(otp_code, valid_window=1):
            logger.warning("mfa.enable.verify_failed", user_id=user.id)
            return False

        # Valid -> Save
        # Note: We update via user_service to handle versioning/logging if needed,
        # but the specific user_service.update might filter mfa_secret.
        # So we might need to set it directly or use a specific setter.

        # Updating directly on object, then saving.
        user.mfa_secret = secret
        user.mfa_enabled = True
        # [ZERO TRUST] Rotate session
        user.token_version += 1

        session.add(user)
        # We rely on session commit in the controller or explicitly here.
        # Let's return True and let controller commit.
        return True

    async def generate_recovery_codes(
        self, session: AsyncSession, user: AdminUser
    ) -> list[str]:
        """
        Generate 10 random recovery codes.
        Save HASHES to DB.
        Return PLAINTEXT to user (Once).
        """
        plain_codes = []
        hashed_codes = []

        for _ in range(10):
            # Generate 4-4 format: aaaa-bbbb
            c1 = secrets.token_hex(2)
            c2 = secrets.token_hex(2)
            code = f"{c1}-{c2}"
            plain_codes.append(code)

            # Hash it
            hashed = security.get_password_hash(code)
            hashed_codes.append(hashed)

        user.recovery_codes = hashed_codes
        session.add(user)

        logger.info("mfa.recovery_codes.generated", user_id=user.id)
        return plain_codes


mfa_service = MfaService()
