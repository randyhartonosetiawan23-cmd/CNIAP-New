"""
[H01-FIX] Field-Level Encryption for Sensitive Data.

Provides Fernet-based symmetric encryption for:
- NAS shared secrets
- SNMP community strings
- API keys
- Any sensitive field stored in database

Standards:
- OWASP ASVS V6: Encrypt secrets at rest
- NIST SP 800-57: Key management
"""

from __future__ import annotations

import base64
import hashlib
from typing import Any, Self

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import String, TypeDecorator
from structlog import get_logger

from app.core.config import settings

logger = get_logger("security.encryption")


class FieldEncryption:
    """
    [H01-FIX] Symmetric encryption for database field values.

    Uses Fernet (AES-128-CBC with HMAC-SHA256) for authenticated encryption.
    Key is derived from app SECRET_KEY using PBKDF2.
    """

    _instance: FieldEncryption | None = None
    _fernet: Fernet | None = None

    def __new__(cls) -> Self:
        """Singleton pattern to ensure single key derivation."""
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialize()
        return cls._instance

    def _initialize(self) -> None:
        """Derive Fernet key from application SECRET_KEY."""
        try:
            secret_key = settings.SECRET_KEY.get_secret_value()

            # Use PBKDF2 to derive a proper 32-byte key for Fernet
            # Salt is static but combined with SECRET_KEY for uniqueness
            salt = b"campus-nms-field-encryption-v1"

            derived_key = hashlib.pbkdf2_hmac(
                "sha256",
                secret_key.encode("utf-8"),
                salt,
                iterations=100_000,
                dklen=32,
            )

            # Fernet requires URL-safe base64 encoded 32-byte key
            fernet_key = base64.urlsafe_b64encode(derived_key)
            self._fernet = Fernet(fernet_key)

            logger.info("field_encryption.initialized")

        except Exception as e:
            logger.exception("field_encryption.init_failed", error=str(e))
            msg = "Failed to initialize field encryption"
            raise RuntimeError(msg) from e

    def encrypt(self, plaintext: str) -> str:
        """
        Encrypt a string value.

        Args:
            plaintext: The sensitive value to encrypt

        Returns:
            Base64-encoded encrypted value with "enc:" prefix

        Example:
            encrypted = field_encryption.encrypt("my-secret")
            # Returns: "enc:gAAAAABh..."
        """
        if not plaintext:
            return plaintext

        if not self._fernet:
            msg = "Encryption not initialized"
            raise RuntimeError(msg)

        # Check if already encrypted
        if plaintext.startswith("enc:"):
            return plaintext

        try:
            encrypted = self._fernet.encrypt(plaintext.encode("utf-8"))
            return f"enc:{encrypted.decode('utf-8')}"
        except Exception as e:
            logger.exception("field_encryption.encrypt_failed", error=str(e))
            raise

    def decrypt(self, ciphertext: str) -> str:
        """
        Decrypt a string value.

        Args:
            ciphertext: The encrypted value (with "enc:" prefix)

        Returns:
            Decrypted plaintext value

        Example:
            plaintext = field_encryption.decrypt("enc:gAAAAABh...")
            # Returns: "my-secret"
        """
        if not ciphertext:
            return ciphertext

        if not self._fernet:
            msg = "Encryption not initialized"
            raise RuntimeError(msg)

        # If not encrypted, return as-is (backward compatibility)
        if not ciphertext.startswith("enc:"):
            return ciphertext

        try:
            encrypted_data = ciphertext[4:]  # Remove "enc:" prefix
            decrypted = self._fernet.decrypt(encrypted_data.encode("utf-8"))
            return decrypted.decode("utf-8")
        except InvalidToken:
            logger.exception("field_encryption.decrypt_failed", reason="invalid_token")
            msg = "Failed to decrypt: invalid token or corrupted data"
            raise ValueError(
                msg,
            ) from None
        except Exception as e:
            logger.exception("field_encryption.decrypt_failed", error=str(e))
            raise

    def is_encrypted(self, value: str) -> bool:
        """Check if a value is already encrypted."""
        return bool(value and value.startswith("enc:"))


# Singleton instance
field_encryption = FieldEncryption()


# ==============================================================================
# SQLAlchemy TypeDecorator for automatic encryption
# ==============================================================================


class EncryptedString(TypeDecorator):
    """
    [H01-FIX] SQLAlchemy TypeDecorator for automatic field encryption.

    Usage in models:
        secret: Mapped[str] = mapped_column(EncryptedString(60))

    Data is automatically:
    - Encrypted when written to database
    - Decrypted when read from database
    """

    impl = String
    cache_ok = True

    def process_bind_param(self, value: str | None, dialect: Any) -> str | None:
        """Encrypt value before storing in database."""
        if value is None:
            return None
        return field_encryption.encrypt(value)

    def process_result_value(self, value: str | None, dialect: Any) -> str | None:
        """Decrypt value when loading from database."""
        if value is None:
            return None
        return field_encryption.decrypt(value)


# ==============================================================================
# Migration helper for encrypting existing plaintext secrets
# ==============================================================================


async def migrate_nas_secrets_to_encrypted() -> dict[str, Any]:
    """
    [H01-FIX] One-time migration to encrypt existing plaintext NAS secrets.

    Run via management command:
        python -m app.security.encryption migrate

    Returns:
        Migration statistics
    """
    from app.core.db import get_async_session

    stats = {
        "total": 0,
        "encrypted": 0,
        "already_encrypted": 0,
        "errors": 0,
    }

    async with get_async_session() as session:
        from sqlalchemy import text

        # Use raw SQL to avoid ORM relationship issues
        result = await session.execute(
            text("SELECT id, nasname, secret FROM nas WHERE secret IS NOT NULL"),
        )
        nas_entries = result.fetchall()

        for nas in nas_entries:
            stats["total"] += 1
            nas_id, nasname, secret = nas.id, nas.nasname, nas.secret

            if not secret:
                continue

            if field_encryption.is_encrypted(secret):
                stats["already_encrypted"] += 1
                continue

            try:
                # Encrypt the secret
                encrypted_secret = field_encryption.encrypt(secret)
                await session.execute(
                    text("UPDATE nas SET secret = :secret WHERE id = :id"),
                    {"secret": encrypted_secret, "id": nas_id},
                )
                stats["encrypted"] += 1
                logger.info(
                    "nas_secret.encrypted",
                    nas_id=nas_id,
                    nasname=nasname,
                )
            except Exception as e:
                stats["errors"] += 1
                logger.exception(
                    "nas_secret.encryption_failed",
                    nas_id=nas_id,
                    error=str(e),
                )

        await session.commit()

    logger.info("nas_secret_migration.complete", **stats)
    return stats


if __name__ == "__main__":
    import asyncio

    # Run migration
    asyncio.run(migrate_nas_secrets_to_encrypted())
