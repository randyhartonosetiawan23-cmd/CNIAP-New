
import secrets
from typing import TYPE_CHECKING

import pyotp
from structlog import get_logger

from app.security import manager as security

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.identity.models.user_model import AdminUser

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
            name=user.email,
            issuer_name="CNIAP",
        )

    async def enable_mfa(
        self,
        session: AsyncSession,
        user: AdminUser,
        secret: str,
        otp_code: str,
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
        self,
        session: AsyncSession,
        user: AdminUser,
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

    async def disable_mfa(
        self,
        session: AsyncSession,
        user: AdminUser,
        otp_or_recovery_code: str,
    ) -> bool:
        """
        Disable MFA for a user.

        [SECURITY] Requires verification via:
        1. Valid TOTP code from current secret, OR
        2. Valid recovery code

        [ZERO TRUST] After disabling:
        - Invalidate all existing sessions via token_version
        - Clear MFA secret and recovery codes

        Returns:
            True if MFA disabled successfully, False if verification failed.
        """
        if not user.mfa_enabled or not user.mfa_secret:
            logger.warning("mfa.disable.not_enabled", user_id=user.id)
            return False

        # Verify via TOTP
        totp = pyotp.TOTP(user.mfa_secret)
        totp_valid = totp.verify(otp_or_recovery_code, valid_window=1)

        recovery_valid = False

        # If TOTP failed, check recovery codes
        if not totp_valid and user.recovery_codes:
            for i, hashed_code in enumerate(user.recovery_codes):
                if security.verify_password(otp_or_recovery_code, hashed_code):
                    recovery_valid = True
                    # Remove used recovery code (use-once policy)
                    user.recovery_codes = [
                        c for j, c in enumerate(user.recovery_codes) if j != i
                    ]
                    break

        if not totp_valid and not recovery_valid:
            logger.warning("mfa.disable.verify_failed", user_id=user.id)
            return False

        # Clear MFA data
        user.mfa_enabled = False
        user.mfa_secret = None
        user.recovery_codes = []

        # [ZERO TRUST] Invalidate all existing sessions
        user.token_version += 1

        session.add(user)
        logger.info("mfa.disabled", user_id=user.id)
        return True

    def verify_totp(self, secret: str, otp_code: str) -> bool:
        """
        Verify a TOTP code against a secret.

        [SECURITY] Uses valid_window=1 to allow for clock drift
        (current period +/- 1 = 90 seconds total window).
        """
        totp = pyotp.TOTP(secret)
        return totp.verify(otp_code, valid_window=1)

    def verify_recovery_code(
        self,
        recovery_codes: list[str],
        code: str,
    ) -> tuple[bool, int]:
        """
        Verify a recovery code against stored hashes.

        Returns:
            Tuple of (is_valid, index) where index is position of matched code.
            If not valid, returns (False, -1).
        """
        for i, hashed_code in enumerate(recovery_codes):
            if security.verify_password(code, hashed_code):
                return True, i
        return False, -1


mfa_service = MfaService()
