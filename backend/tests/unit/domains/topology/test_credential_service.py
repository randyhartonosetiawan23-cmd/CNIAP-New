from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.topology.models.credential_model import DeviceCredential
from app.domains.topology.schemas.credential import (
    DeviceCredentialCreate,
    DeviceCredentialUpdate,
)
from app.domains.topology.services.credential_service import CredentialService
from sqlmodel import Session


@pytest.fixture
def mock_session():
    return AsyncMock(spec=Session)


@pytest.fixture
def credential_service():
    return CredentialService()


@pytest.mark.asyncio
async def test_create_credential(credential_service, mock_session):
    obj_in = DeviceCredentialCreate(
        name="Test Credential",
        protocol="ssh",
        username="admin",
        password="securepassword",
        description="Test Description",
    )
    created_by = "testuser"

    # Mock session methods (add, commit, refresh)
    mock_session.add = MagicMock()
    mock_session.commit = MagicMock()
    mock_session.refresh = MagicMock()

    result = await credential_service.create(mock_session, obj_in, created_by)

    assert result.name == "Test Credential"
    assert result.protocol == "ssh"
    assert result.password_enc == "enc:securepassword"  # Verifying simulated encryption
    assert result.created_by == created_by
    mock_session.add.assert_called_once()
    mock_session.commit.assert_called_once()
    mock_session.refresh.assert_called_once()


@pytest.mark.asyncio
async def test_get_multi(credential_service, mock_session):
    mock_exec = MagicMock()
    mock_exec.all.return_value = [
        DeviceCredential(name="C1"),
        DeviceCredential(name="C2"),
    ]
    mock_session.exec = MagicMock(return_value=mock_exec)

    results = await credential_service.get_multi(mock_session, skip=0, limit=10)

    assert len(results) == 2
    assert results[0].name == "C1"


@pytest.mark.asyncio
async def test_update_credential(credential_service, mock_session):
    original = DeviceCredential(id=1, name="Original", username="old")
    update_data = DeviceCredentialUpdate(name="Updated", username="new")

    mock_session.add = MagicMock()
    mock_session.commit = MagicMock()
    mock_session.refresh = MagicMock()

    result = await credential_service.update(mock_session, original, update_data)

    assert result.name == "Updated"
    assert result.username == "new"
    mock_session.add.assert_called_once()
    mock_session.commit.assert_called_once()


@pytest.mark.asyncio
async def test_update_credential_secret(credential_service, mock_session):
    original = DeviceCredential(id=1, name="Original", password_enc="enc:old")
    update_data = DeviceCredentialUpdate(password="newsecret")

    mock_session.add = MagicMock()
    mock_session.commit = MagicMock()
    mock_session.refresh = MagicMock()

    result = await credential_service.update(mock_session, original, update_data)

    assert result.password_enc == "enc:newsecret"


@pytest.mark.asyncio
async def test_remove_credential(credential_service, mock_session):
    mock_obj = DeviceCredential(id=1, name="To Delete")
    mock_session.get = MagicMock(return_value=mock_obj)
    mock_session.delete = MagicMock()
    mock_session.commit = MagicMock()

    result = await credential_service.remove(mock_session, 1)

    assert result == mock_obj
    mock_session.delete.assert_called_once_with(mock_obj)
    mock_session.commit.assert_called_once()
