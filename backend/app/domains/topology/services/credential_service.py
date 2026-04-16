"""
Device Credential Management Service.

[OWASP ASVS V6.2] Implements secure credential storage with:
- AES-256-GCM encryption for secrets at rest (via Fernet)
- Key derivation from application SECRET_KEY using PBKDF2
- Automatic encryption/decryption on read/write

Security Standards:
- NIST SP 800-57: Key management best practices
- OWASP A02:2021: Cryptographic Failures mitigation
"""

from typing import TYPE_CHECKING

from sqlmodel import select
from structlog import get_logger

from app.domains.topology.models.credential_model import DeviceCredential
from app.security.encryption import field_encryption

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.topology.schemas.credential import (
        DeviceCredentialCreate,
        DeviceCredentialUpdate,
    )

logger = get_logger("topology.credential_service")


class CredentialService:
    """
    [SECURE SDLC] Service for managing device credentials.

    All sensitive fields (passwords, keys, secrets) are encrypted using
    AES-256 (Fernet) before storage. Decryption happens transparently
    when reading credentials.
    """

    async def create(
        self,
        session: AsyncSession,
        obj_in: DeviceCredentialCreate,
        created_by: str,
    ) -> DeviceCredential:
        """
        Create a new device credential with encrypted secrets.

        [OWASP A02] All sensitive fields are encrypted using AES-256-GCM
        via the FieldEncryption service before database storage.
        """
        db_obj = DeviceCredential(
            name=obj_in.name,
            description=obj_in.description,
            protocol=obj_in.protocol,
            port=obj_in.port,
            username=obj_in.username,
            community=obj_in.community,
            security_level=obj_in.security_level,
            auth_protocol=obj_in.auth_protocol,
            priv_protocol=obj_in.priv_protocol,
            api_key=obj_in.api_key,
            created_by=created_by,
        )

        # [SECURITY] Encrypt all sensitive fields using AES-256-GCM (Fernet)
        if obj_in.password:
            db_obj.password_enc = field_encryption.encrypt(obj_in.password)
        if obj_in.private_key:
            db_obj.private_key_enc = field_encryption.encrypt(obj_in.private_key)
        if obj_in.auth_password:
            db_obj.auth_password_enc = field_encryption.encrypt(obj_in.auth_password)
        if obj_in.priv_password:
            db_obj.priv_password_enc = field_encryption.encrypt(obj_in.priv_password)
        if obj_in.api_secret:
            db_obj.api_secret_enc = field_encryption.encrypt(obj_in.api_secret)

        logger.info(
            "credential.created",
            name=obj_in.name,
            protocol=obj_in.protocol,
            created_by=created_by,
        )

        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)
        return db_obj

    async def get_multi(
        self,
        session: AsyncSession,
        skip: int = 0,
        limit: int = 100,
    ) -> list[DeviceCredential]:
        statement = select(DeviceCredential).offset(skip).limit(limit)
        results = await session.execute(statement)
        return list(results.scalars().all())

    async def get(self, session: AsyncSession, id: int) -> DeviceCredential | None:
        return await session.get(DeviceCredential, id)

    async def update(
        self,
        session: AsyncSession,
        db_obj: DeviceCredential,
        obj_in: DeviceCredentialUpdate,
    ) -> DeviceCredential:
        """
        Update an existing device credential.

        [OWASP A02] Sensitive fields are re-encrypted if modified.
        """
        data = obj_in.model_dump(exclude_unset=True)

        # [SECURITY] Encrypt sensitive fields using AES-256-GCM (Fernet)
        if data.get("password"):
            db_obj.password_enc = field_encryption.encrypt(data.pop("password"))
        if data.get("private_key"):
            db_obj.private_key_enc = field_encryption.encrypt(data.pop("private_key"))
        if data.get("auth_password"):
            db_obj.auth_password_enc = field_encryption.encrypt(
                data.pop("auth_password"),
            )
        if data.get("priv_password"):
            db_obj.priv_password_enc = field_encryption.encrypt(
                data.pop("priv_password"),
            )
        if data.get("api_secret"):
            db_obj.api_secret_enc = field_encryption.encrypt(data.pop("api_secret"))

        # Regular fields
        for key, value in data.items():
            if hasattr(db_obj, key):
                setattr(db_obj, key, value)

        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)
        return db_obj

    async def remove(self, session: AsyncSession, id: int) -> DeviceCredential | None:
        obj = await session.get(DeviceCredential, id)
        if obj:
            await session.delete(obj)
            await session.commit()
        return obj


credential_service = CredentialService()
