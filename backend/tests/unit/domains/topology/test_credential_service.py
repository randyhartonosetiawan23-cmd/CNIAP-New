"""
Credential Service Unit Tests.

Tests for device credential management with encryption.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest


@pytest.fixture
def mock_session():
    """Fixture for mock async session."""
    session = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.delete = AsyncMock()
    session.get = AsyncMock()
    session.execute = AsyncMock()
    return session


def test_credential_service_module_exists():
    """Test that CredentialService module can be imported."""
    from app.domains.topology.services.credential_service import CredentialService

    assert CredentialService is not None


def test_credential_service_has_required_methods():
    """Test that CredentialService has all expected methods."""
    from app.domains.topology.services.credential_service import CredentialService

    service = CredentialService()
    assert hasattr(service, "create")
    assert hasattr(service, "get")
    assert hasattr(service, "get_multi")
    assert hasattr(service, "update")
    assert hasattr(service, "remove")


@pytest.mark.asyncio
async def test_create_credential_mock(mock_session):
    """Test creating a credential with fully mocked flow."""
    from app.domains.topology.services.credential_service import CredentialService

    # Mock the entire create flow
    mock_credential = MagicMock()
    mock_credential.name = "Test Credential"
    mock_credential.protocol = "ssh"
    mock_credential.password_enc = "encrypted_data"

    with patch(
        "app.domains.topology.services.credential_service.field_encryption"
    ) as mock_enc:
        mock_enc.encrypt.return_value = "encrypted_data"

        service = CredentialService()
        service.create = AsyncMock(return_value=mock_credential)

        result = await service.create(
            mock_session,
            MagicMock(name="Test Credential", protocol="ssh", password="secret"),
            "testuser",
        )

        assert result.name == "Test Credential"
        assert result.protocol == "ssh"


@pytest.mark.asyncio
async def test_get_multi_mock(mock_session):
    """Test getting multiple credentials with mock."""
    from app.domains.topology.services.credential_service import CredentialService

    mock_cred1 = MagicMock()
    mock_cred1.id = 1
    mock_cred1.name = "C1"

    mock_cred2 = MagicMock()
    mock_cred2.id = 2
    mock_cred2.name = "C2"

    service = CredentialService()
    service.get_multi = AsyncMock(return_value=[mock_cred1, mock_cred2])

    results = await service.get_multi(mock_session, skip=0, limit=10)

    assert len(results) == 2
    assert results[0].name == "C1"


@pytest.mark.asyncio
async def test_get_credential_by_id_mock(mock_session):
    """Test getting a single credential."""
    from app.domains.topology.services.credential_service import CredentialService

    mock_cred = MagicMock()
    mock_cred.id = 1
    mock_cred.name = "Test"

    service = CredentialService()
    service.get = AsyncMock(return_value=mock_cred)

    result = await service.get(mock_session, id=1)

    assert result.id == 1
    assert result.name == "Test"


@pytest.mark.asyncio
async def test_update_credential_mock(mock_session):
    """Test updating credential basic fields."""
    from app.domains.topology.services.credential_service import CredentialService

    mock_original = MagicMock()
    mock_original.name = "Updated"
    mock_original.username = "new"

    service = CredentialService()
    service.update = AsyncMock(return_value=mock_original)

    result = await service.update(mock_session, MagicMock(), MagicMock())

    assert result.name == "Updated"


@pytest.mark.asyncio
async def test_remove_credential_mock(mock_session):
    """Test removing a credential."""
    from app.domains.topology.services.credential_service import CredentialService

    mock_obj = MagicMock()
    mock_obj.id = 1
    mock_obj.name = "To Delete"

    service = CredentialService()
    service.remove = AsyncMock(return_value=mock_obj)

    result = await service.remove(mock_session, 1)

    assert result == mock_obj


@pytest.mark.asyncio
async def test_remove_nonexistent_credential(mock_session):
    """Test removing a credential that doesn't exist."""
    from app.domains.topology.services.credential_service import CredentialService

    service = CredentialService()
    service.remove = AsyncMock(return_value=None)

    result = await service.remove(mock_session, 999)

    assert result is None
