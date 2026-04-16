"""
Unit tests for nornir_service.py.

Tests:
- Service initialization
- Device backup operations
- Command execution
- Config push operations
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.automation.services.nornir_service import (
    COMMAND_TIMEOUT,
    MAX_DEVICES_PER_JOB,
    NornirService,
)

# ==============================================================================
# SERVICE INITIALIZATION TESTS
# ==============================================================================


class TestNornirServiceInit:
    """Test NornirService initialization."""

    @pytest.mark.asyncio
    async def test_initialize_loads_inventory(self) -> None:
        """Initialize should load inventory from database."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(
                hosts={},
                groups={},
            )
            mock_load.return_value = mock_inventory

            with patch(
                "app.domains.automation.services.nornir_service.InitNornir",
            ) as mock_init:
                mock_nr = MagicMock()
                mock_nr.inventory.hosts = {}
                mock_init.return_value = mock_nr

                service = NornirService(mock_session)
                await service.initialize()

                assert service._initialized is True
                mock_load.assert_called_once_with(mock_session)

    @pytest.mark.asyncio
    async def test_initialize_idempotent(self) -> None:
        """Initialize should only run once."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(hosts={}, groups={})
            mock_load.return_value = mock_inventory

            with patch("app.domains.automation.services.nornir_service.InitNornir"):
                service = NornirService(mock_session)
                await service.initialize()
                await service.initialize()  # Second call

                # Should only load once
                assert mock_load.call_count == 1

    @pytest.mark.asyncio
    async def test_close_resets_state(self) -> None:
        """Close should reset initialization state."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(hosts={}, groups={})
            mock_load.return_value = mock_inventory

            with patch("app.domains.automation.services.nornir_service.InitNornir"):
                service = NornirService(mock_session)
                await service.initialize()

                assert service._initialized is True

                await service.close()

                assert service._initialized is False
                assert service._nr is None


# ==============================================================================
# BACKUP OPERATION TESTS
# ==============================================================================


class TestBackupDevice:
    """Test single device backup."""

    @pytest.mark.asyncio
    async def test_backup_device_not_found(self) -> None:
        """Should return error if device not in inventory."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(hosts={}, groups={})
            mock_load.return_value = mock_inventory

            with patch(
                "app.domains.automation.services.nornir_service.InitNornir",
            ) as mock_init:
                mock_nr = MagicMock()
                mock_nr.inventory.hosts = {}  # Empty inventory
                mock_init.return_value = mock_nr

                service = NornirService(mock_session)
                await service.initialize()

                result = await service.backup_device("nonexistent")

                assert result["success"] is False
                assert "not found" in result["error"]


class TestBackupAll:
    """Test batch backup operations."""

    @pytest.mark.asyncio
    async def test_backup_all_empty_filter(self) -> None:
        """Should return error if no devices match filter."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(hosts={}, groups={})
            mock_load.return_value = mock_inventory

            with patch(
                "app.domains.automation.services.nornir_service.InitNornir",
            ) as mock_init:
                mock_nr = MagicMock()
                mock_nr.inventory.hosts = {}

                # Mock filter to return empty
                mock_filtered = MagicMock()
                mock_filtered.inventory.hosts = {}
                mock_nr.filter.return_value = mock_filtered

                mock_init.return_value = mock_nr

                service = NornirService(mock_session)
                await service.initialize()

                result = await service.backup_all(group="nonexistent")

                assert result["success"] is False
                assert "No devices" in result["error"]


# ==============================================================================
# COMMAND EXECUTION TESTS
# ==============================================================================


class TestRunCommand:
    """Test ad-hoc command execution."""

    @pytest.mark.asyncio
    async def test_command_device_not_found(self) -> None:
        """Should return error if device not found."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(hosts={}, groups={})
            mock_load.return_value = mock_inventory

            with patch(
                "app.domains.automation.services.nornir_service.InitNornir",
            ) as mock_init:
                mock_nr = MagicMock()
                mock_nr.inventory.hosts = {}
                mock_init.return_value = mock_nr

                service = NornirService(mock_session)
                await service.initialize()

                result = await service.run_command("missing", "show version")

                assert result["success"] is False
                assert "not found" in result["error"]


# ==============================================================================
# CONFIG PUSH TESTS
# ==============================================================================


class TestPushConfig:
    """Test config push operations."""

    @pytest.mark.asyncio
    async def test_push_device_not_found(self) -> None:
        """Should return error if device not found."""
        mock_session = AsyncMock()

        with patch(
            "app.domains.automation.services.nornir_service.load_inventory_from_db",
        ) as mock_load:
            mock_inventory = MagicMock()
            mock_inventory.load.return_value = MagicMock(hosts={}, groups={})
            mock_load.return_value = mock_inventory

            with patch(
                "app.domains.automation.services.nornir_service.InitNornir",
            ) as mock_init:
                mock_nr = MagicMock()
                mock_nr.inventory.hosts = {}
                mock_init.return_value = mock_nr

                service = NornirService(mock_session)
                await service.initialize()

                result = await service.push_config(
                    "nonexistent",
                    "interface eth0\nno shutdown",
                    dry_run=True,
                )

                assert result["success"] is False
                assert "not found" in result["error"]


# ==============================================================================
# CONFIGURATION TESTS
# ==============================================================================


class TestConfiguration:
    """Test service configuration constants."""

    def test_max_devices_limit(self) -> None:
        """Max devices per job should be reasonable."""
        assert MAX_DEVICES_PER_JOB > 0
        assert MAX_DEVICES_PER_JOB <= 200

    def test_command_timeout(self) -> None:
        """Command timeout should be reasonable."""
        assert COMMAND_TIMEOUT >= 10
        assert COMMAND_TIMEOUT <= 120
