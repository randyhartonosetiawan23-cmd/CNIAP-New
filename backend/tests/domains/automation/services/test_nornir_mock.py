"""
Nornir Service Unit Tests.

Tests for network automation via Nornir service.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest


def test_nornir_service_module_exists():
    """Test that NornirService module can be imported."""
    from app.domains.automation.services.nornir_service import NornirService

    assert NornirService is not None


@pytest.mark.asyncio
async def test_run_command_mock():
    """Test running a command via mocked Nornir service."""
    from app.domains.automation.services.nornir_service import NornirService

    mock_session = AsyncMock()
    service = NornirService(session=mock_session)

    # Mock the _nr object with inventory
    mock_nr = MagicMock()
    mock_nr.inventory.hosts = {"switch-01": MagicMock()}
    service._nr = mock_nr

    with patch.object(service, "initialize", new_callable=AsyncMock):
        with patch.object(
            service,
            "_run_in_thread",
            new_callable=AsyncMock,
        ) as mock_run:
            mock_run.return_value = {
                "success": True,
                "output": "Packet loss: 0%",
            }

            result = await service.run_command(
                device_name="switch-01",
                command="ping 8.8.8.8",
            )

            assert result["success"] is True
            assert "Packet loss: 0%" in result["output"]


@pytest.mark.asyncio
async def test_push_config_mock():
    """Test pushing config via mocked Nornir service."""
    from app.domains.automation.services.nornir_service import NornirService

    mock_session = AsyncMock()
    service = NornirService(session=mock_session)

    # Mock the _nr object with inventory
    mock_nr = MagicMock()
    mock_nr.inventory.hosts = {"router-01": MagicMock()}
    service._nr = mock_nr

    with patch.object(service, "initialize", new_callable=AsyncMock):
        with patch.object(
            service,
            "_run_in_thread",
            new_callable=AsyncMock,
        ) as mock_run:
            mock_run.return_value = {
                "success": True,
                "message": "Config applied",
            }

            result = await service.push_config(
                device_name="router-01",
                config="interface eth0\n ip address 10.0.0.1/24",
            )

            assert result["success"] is True


@pytest.mark.asyncio
async def test_backup_device_mock():
    """Test backing up device config."""
    from app.domains.automation.services.nornir_service import NornirService

    mock_session = AsyncMock()
    service = NornirService(session=mock_session)

    # Mock the _nr object with inventory
    mock_nr = MagicMock()
    mock_nr.inventory.hosts = {"switch-01": MagicMock()}
    service._nr = mock_nr

    with patch.object(service, "initialize", new_callable=AsyncMock):
        with patch.object(
            service,
            "_run_in_thread",
            new_callable=AsyncMock,
        ) as mock_run:
            mock_run.return_value = {
                "success": True,
                "config": "running-config...",
            }

            result = await service.backup_device(device_name="switch-01")

            assert result["success"] is True


@pytest.mark.asyncio
async def test_device_not_in_inventory():
    """Test handling device not in inventory."""
    from app.domains.automation.services.nornir_service import NornirService

    mock_session = AsyncMock()
    service = NornirService(session=mock_session)

    # Mock the _nr object with empty inventory
    mock_nr = MagicMock()
    mock_nr.inventory.hosts = {}  # Empty inventory
    service._nr = mock_nr

    with patch.object(service, "initialize", new_callable=AsyncMock):
        result = await service.run_command(
            device_name="nonexistent-device",
            command="show version",
        )

        assert result["success"] is False
        assert "not found" in result["error"]
