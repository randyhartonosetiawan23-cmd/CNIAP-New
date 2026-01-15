from sqlmodel import Session, select

from app.domains.topology.models.credential_model import DeviceCredential
from app.domains.topology.schemas.credential import (
    DeviceCredentialCreate,
    DeviceCredentialUpdate,
)


class CredentialService:
    async def create(
        self, session: Session, obj_in: DeviceCredentialCreate, created_by: str
    ) -> DeviceCredential:
        # TODO: Implement Real Encryption here (AES-256)
        # For now, we simulate encryption by storing as is or prefixing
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

        # simulated encryption
        if obj_in.password:
            db_obj.password_enc = f"enc:{obj_in.password}"
        if obj_in.private_key:
            db_obj.private_key_enc = f"enc:{obj_in.private_key}"
        if obj_in.auth_password:
            db_obj.auth_password_enc = f"enc:{obj_in.auth_password}"
        if obj_in.priv_password:
            db_obj.priv_password_enc = f"enc:{obj_in.priv_password}"
        if obj_in.api_secret:
            db_obj.api_secret_enc = f"enc:{obj_in.api_secret}"

        session.add(db_obj)
        session.commit()
        session.refresh(db_obj)
        return db_obj

    async def get_multi(
        self, session: Session, skip: int = 0, limit: int = 100
    ) -> list[DeviceCredential]:
        statement = select(DeviceCredential).offset(skip).limit(limit)
        results = session.exec(statement)
        return list(results.all())

    async def get(self, session: Session, id: int) -> DeviceCredential | None:
        return session.get(DeviceCredential, id)

    async def update(
        self, session: Session, db_obj: DeviceCredential, obj_in: DeviceCredentialUpdate
    ) -> DeviceCredential:
        data = obj_in.model_dump(exclude_unset=True)

        # Handle Secrets
        if data.get("password"):
            db_obj.password_enc = f"enc:{data.pop('password')}"
        if data.get("private_key"):
            db_obj.private_key_enc = f"enc:{data.pop('private_key')}"
        # ... others ...

        # Regular fields
        for key, value in data.items():
            if hasattr(db_obj, key):
                setattr(db_obj, key, value)

        session.add(db_obj)
        session.commit()
        session.refresh(db_obj)
        return db_obj

    async def remove(self, session: Session, id: int) -> DeviceCredential | None:
        obj = session.get(DeviceCredential, id)
        if obj:
            session.delete(obj)
            session.commit()
        return obj


credential_service = CredentialService()
