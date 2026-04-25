from typing import TYPE_CHECKING

import pytest
from app.domains.topology.schemas.credential import (
    DeviceCredentialCreate,
    DeviceCredentialUpdate,
)
from app.domains.topology.services.credential_service import credential_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
async def test_credential_crud(db_session: AsyncSession):
    """Test full CRUD lifecycle for device credentials."""
    # Create
    create_data = DeviceCredentialCreate(
        name="Test SSH Cred",
        protocol="ssh",
        username="admin",
        password="secure_password_123",
        api_secret="api_key_secret",
    )
    obj = await credential_service.create(
        db_session,
        obj_in=create_data,
        created_by="test_admin",
    )

    assert obj.id is not None
    assert obj.name == "Test SSH Cred"
    assert obj.password_enc is not None
    assert obj.api_secret_enc is not None

    # Get by ID
    found = await credential_service.get(db_session, obj.id)
    assert found.id == obj.id
    assert found.username == "admin"

    # List (Get Multi)
    multi = await credential_service.get_multi(db_session)
    assert len(multi) >= 1
    assert any(c.id == obj.id for c in multi)

    # Update
    update_data = DeviceCredentialUpdate(
        name="Updated SSH Cred",
        password="new_password_abc",
    )
    updated = await credential_service.update(
        db_session,
        db_obj=obj,
        obj_in=update_data,
    )
    assert updated.name == "Updated SSH Cred"
    assert updated.password_enc is not None

    # Remove
    removed = await credential_service.remove(db_session, obj.id)
    assert removed.id == obj.id

    # Verify removal
    not_found = await credential_service.get(db_session, obj.id)
    assert not_found is None


@pytest.mark.asyncio
async def test_remove_credential_not_found(db_session: AsyncSession):
    """Test removing non-existent credential returns None."""
    res = await credential_service.remove(db_session, id=999999)
    assert res is None
