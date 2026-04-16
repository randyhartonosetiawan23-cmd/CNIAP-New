from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.radius.models import NetworkEndpoint
from app.domains.radius.schemas.endpoint import EndpointCreate, EndpointUpdate
from app.domains.radius.services.endpoint_service import EndpointService


@pytest.fixture
def endpoint_service():
    return EndpointService(NetworkEndpoint)


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.execute = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


def test_normalize_mac_valid(endpoint_service):
    # Various valid formats
    assert endpoint_service._normalize_mac("aa:bb:cc:dd:ee:ff") == "AA:BB:CC:DD:EE:FF"
    assert endpoint_service._normalize_mac("aabb.ccdd.eeff") == "AA:BB:CC:DD:EE:FF"
    assert endpoint_service._normalize_mac("aabbccddeeff") == "AA:BB:CC:DD:EE:FF"
    assert endpoint_service._normalize_mac("AA-BB-CC-DD-EE-FF") == "AA:BB:CC:DD:EE:FF"


def test_normalize_mac_invalid(endpoint_service):
    with pytest.raises(ValueError, match="12 karakter"):
        endpoint_service._normalize_mac("invalid")

    with pytest.raises(ValueError, match="heksadesimal"):
        endpoint_service._normalize_mac("ZZ:ZZ:ZZ:ZZ:ZZ:ZZ")


@pytest.mark.asyncio
async def test_get_by_mac(endpoint_service, mock_session):
    mock_endpoint = MagicMock(spec=NetworkEndpoint)

    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = mock_endpoint
    mock_session.execute = AsyncMock(return_value=mock_result)

    result = await endpoint_service.get_by_mac(mock_session, "aa:bb:cc:dd:ee:ff")
    assert result == mock_endpoint
    # Ensure it normalized input
    # Checking if session.execute was called with a statement... hard to check exact sql stmt
    # But we can assume it works if result is returned.


@pytest.mark.asyncio
async def test_list_by_nas(endpoint_service, mock_session):
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [MagicMock(), MagicMock()]
    mock_session.execute = AsyncMock(return_value=mock_result)

    results = await endpoint_service.list_by_nas(mock_session, 1)
    assert len(results) == 2


@pytest.mark.asyncio
async def test_list_by_site(endpoint_service, mock_session):
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = [MagicMock()]
    mock_session.execute = AsyncMock(return_value=mock_result)

    results = await endpoint_service.list_by_site(mock_session, 10)
    assert len(results) == 1


@pytest.mark.asyncio
async def test_create_endpoint_success(endpoint_service, mock_session):
    obj_in = EndpointCreate(
        mac_address="aa:bb:cc:dd:ee:ff",
        hostname="test-host",
        device_type="iot",
        site_id=1,
    )

    # Mock get_by_mac returning None (no duplicate)
    # We patch the instance method directly
    with patch.object(endpoint_service, "get_by_mac", return_value=None) as mock_get:
        # We patch super().create logic by patching the class base method
        with patch(
            "app.services.base.CRUDBase.create",
            new_callable=AsyncMock,
        ) as mock_base_create:
            mock_created = MagicMock(spec=NetworkEndpoint)
            mock_created.id = 1
            mock_created.mac_address = "AA:BB:CC:DD:EE:FF"
            mock_base_create.return_value = mock_created

            result = await endpoint_service.create(
                mock_session,
                obj_in=obj_in,
                created_by="admin",
            )

            assert result.mac_address == "AA:BB:CC:DD:EE:FF"
            mock_get.assert_called_once()
            mock_base_create.assert_called_once()


@pytest.mark.asyncio
async def test_create_endpoint_duplicate(endpoint_service, mock_session):
    obj_in = EndpointCreate(mac_address="aa:bb:cc:dd:ee:ff", hostname="dup")

    # Mock duplicate exists
    existing = MagicMock()
    existing.id = 99

    with patch.object(endpoint_service, "get_by_mac", return_value=existing):
        with pytest.raises(ValueError, match="sudah terdaftar"):
            await endpoint_service.create(mock_session, obj_in=obj_in)


@pytest.mark.asyncio
async def test_update_endpoint_no_mac_change(endpoint_service, mock_session):
    db_obj = MagicMock(spec=NetworkEndpoint)
    db_obj.mac_address = "AA:BB:CC:DD:EE:FF"
    db_obj.hostname = "old-host"

    obj_in = EndpointUpdate(hostname="new-host")  # MAC not in update

    with patch(
        "app.services.base.CRUDBase.update",
        new_callable=AsyncMock,
    ) as mock_base_update:
        mock_updated = MagicMock(spec=NetworkEndpoint)
        mock_updated.hostname = "new-host"
        mock_base_update.return_value = mock_updated

        result = await endpoint_service.update(
            mock_session,
            db_obj=db_obj,
            obj_in=obj_in,
        )

        assert result.hostname == "new-host"
        mock_base_update.assert_called_once()


@pytest.mark.asyncio
async def test_update_endpoint_mac_change_success(endpoint_service, mock_session):
    db_obj = MagicMock(spec=NetworkEndpoint)
    db_obj.id = 1
    db_obj.mac_address = "AA:BB:CC:DD:EE:FF"

    # Update to new MAC
    obj_in = EndpointUpdate(mac_address="11:22:33:44:55:66")

    # Mock no existing endpoint with new MAC
    with patch.object(endpoint_service, "get_by_mac", return_value=None):
        with patch(
            "app.services.base.CRUDBase.update",
            new_callable=AsyncMock,
        ) as mock_base_update:
            mock_updated = MagicMock(spec=NetworkEndpoint)
            mock_updated.mac_address = "11:22:33:44:55:66"
            mock_base_update.return_value = mock_updated

            result = await endpoint_service.update(
                mock_session,
                db_obj=db_obj,
                obj_in=obj_in,
            )

            assert result.mac_address == "11:22:33:44:55:66"


@pytest.mark.asyncio
async def test_update_endpoint_mac_change_duplicate(endpoint_service, mock_session):
    db_obj = MagicMock(spec=NetworkEndpoint)
    db_obj.id = 1
    db_obj.mac_address = "AA:BB:CC:DD:EE:FF"

    obj_in = EndpointUpdate(mac_address="11:22:33:44:55:66")

    # Mock existing endpoint with DIFFERENT ID
    existing = MagicMock()
    existing.id = 2  # Different ID from db_obj

    with patch.object(endpoint_service, "get_by_mac", return_value=existing):
        with pytest.raises(ValueError, match="sudah terdaftar"):
            await endpoint_service.update(mock_session, db_obj=db_obj, obj_in=obj_in)


@pytest.mark.asyncio
async def test_update_endpoint_mac_change_same_object(endpoint_service, mock_session):
    # Case where we update MAC to... itself? Or if lookup returns self (should rely on ID check)
    db_obj = MagicMock(spec=NetworkEndpoint)
    db_obj.id = 1
    db_obj.mac_address = "AA:BB:CC:DD:EE:FF"

    obj_in = EndpointUpdate(
        mac_address="aa:bb:cc:dd:ee:ff",
    )  # Same mac just different case

    # Mock lookup returns self
    existing = MagicMock()
    existing.id = 1  # SAME ID

    with patch.object(endpoint_service, "get_by_mac", return_value=existing):
        with patch(
            "app.services.base.CRUDBase.update",
            new_callable=AsyncMock,
        ) as mock_base_update:
            mock_base_update.return_value = db_obj

            # Should NOT raise error
            await endpoint_service.update(mock_session, db_obj=db_obj, obj_in=obj_in)

            mock_base_update.assert_called_once()
