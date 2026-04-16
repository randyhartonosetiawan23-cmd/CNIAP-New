import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.topology.services.discovery_service import DiscoveryService


@pytest.fixture
def discovery_service():
    return DiscoveryService()


@pytest.fixture
def mock_session():
    return AsyncMock()


@pytest.fixture
def mock_broker():
    with patch(
        "app.domains.topology.services.discovery_service.broker",
        new_callable=AsyncMock,
    ) as m:
        yield m


@pytest.fixture
def mock_cache():
    with patch("app.core.cache.cache.redis", new_callable=AsyncMock) as m:
        yield m


# =========================================================================
# START NETWORK SCAN
# =========================================================================


@pytest.mark.asyncio
async def test_start_network_scan_success(discovery_service, mock_session, mock_broker):
    # Act
    request_id = await discovery_service.start_network_scan(
        mock_session,
        cidr="192.168.1.0/24",
        snmp_community="private",
    )

    # Assert
    assert request_id is not None
    mock_broker.publish.assert_called_once()
    # Check args
    call_args = mock_broker.publish.call_args
    payload = json.loads(call_args[0][0])
    assert payload["action"] == "get"
    assert len(payload["targets"]) > 0


@pytest.mark.asyncio
async def test_start_network_scan_invalid_cidr(discovery_service, mock_session):
    with pytest.raises(ValueError, match="invalid"):
        await discovery_service.start_network_scan(mock_session, cidr="invalid")


@pytest.mark.asyncio
async def test_start_network_scan_too_large(
    discovery_service,
    mock_session,
    mock_broker,
):
    with pytest.raises(ValueError, match="too large"):
        await discovery_service.start_network_scan(mock_session, cidr="10.0.0.0/8")


# =========================================================================
# CHECK SCAN RESULT
# =========================================================================


@pytest.mark.asyncio
async def test_check_scan_result_found(discovery_service, mock_cache):
    # Arrange
    mock_result = {"status": "completed", "results": []}
    mock_cache.get.return_value = json.dumps(mock_result)

    # Patch at the source where it is imported inside the function
    # But since it imports from app.core.cache, we patch app.core.cache.cache (already done by fixture)
    # The fixture mock_cache patches 'app.core.cache.cache.redis'

    # We must ensure the function sees the patched cache
    # Since imports are inside function, patching app.core.cache.cache GLOBALLY works if we do it right.
    # The fixture does: patch("app.core.cache.cache.redis")

    # Act
    # We don't need context manager here if fixture is active
    result = await discovery_service.check_scan_result("req-123")

    # Assert
    assert result == mock_result


@pytest.mark.asyncio
async def test_check_scan_result_not_ready(discovery_service, mock_cache):
    # Arrange
    mock_cache.get.return_value = None

    # Act
    result = await discovery_service.check_scan_result("req-123")

    # Assert
    assert result is None


# =========================================================================
# PROCESS RESULTS
# =========================================================================


@pytest.mark.asyncio
async def test_process_discovery_results_new_device(discovery_service, mock_session):
    # Arrange
    result_data = {
        "request_id": "req-1",
        "results": [
            {
                "success": True,
                "target": "192.168.1.10",
                "results": [{"oid": "1.3.6.1.2.1.1.5.0", "value": "Switch-A"}],
            },
        ],
    }

    # Mock NAS not found
    # session.execute() returns a Result object (async/await behavior fix)
    mock_result_obj = MagicMock()
    mock_result_obj.scalar_one_or_none.return_value = None

    mock_session.execute.return_value = mock_result_obj

    # Act
    summary = await discovery_service.process_discovery_results(
        mock_session,
        result_data,
    )

    # Assert
    assert summary["devices_found"] == 1
    assert summary["devices_updated"] == 0
    mock_session.commit.assert_called_once()


@pytest.mark.asyncio
async def test_process_discovery_results_update_existing(
    discovery_service,
    mock_session,
):
    # Arrange
    result_data = {
        "request_id": "req-1",
        "results": [
            {
                "success": True,
                "target": "192.168.1.10",
                "results": [{"oid": "1.3.6.1.2.1.1.5.0", "value": "New-Name"}],
            },
        ],
    }

    mock_nas = MagicMock()

    mock_result_obj = MagicMock()
    mock_result_obj.scalar_one_or_none.return_value = mock_nas

    mock_session.execute.return_value = mock_result_obj

    # Act
    summary = await discovery_service.process_discovery_results(
        mock_session,
        result_data,
    )

    # Assert
    assert summary["devices_updated"] == 1
    assert mock_nas.shortname == "New-Name"


# =========================================================================
# PROMOTE TO NAS
# =========================================================================


@pytest.mark.asyncio
async def test_promote_to_nas_success(discovery_service, mock_session):
    # Arrange
    mock_result_obj = MagicMock()
    mock_result_obj.scalar_one_or_none.return_value = None

    mock_session.execute.return_value = mock_result_obj

    # Act
    nas = await discovery_service.promote_to_nas(
        mock_session,
        ip="10.10.10.10",
        shortname="Router-X",
        secret="secret123",
    )

    # Assert
    assert nas.nasname == "10.10.10.10"
    mock_session.add.assert_called_once()


@pytest.mark.asyncio
async def test_promote_to_nas_duplicate(discovery_service, mock_session):
    # Arrange
    mock_result_obj = MagicMock()
    mock_result_obj.scalar_one_or_none.return_value = MagicMock()  # Exists

    mock_session.execute.return_value = mock_result_obj

    # Act & Assert
    with pytest.raises(ValueError, match="already exists"):
        await discovery_service.promote_to_nas(
            mock_session,
            ip="10.10.10.10",
            shortname="X",
            secret="s",
        )
