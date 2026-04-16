"""
Unit tests for vendor_factory.py.

Tests:
- Driver selection based on vendor/operation
- Platform mapping functions
- Connection parameter generation
"""

from __future__ import annotations

from app.domains.automation.services.vendor_factory import (
    OperationType,
    VendorDriverFactory,
    get_optimal_driver,
    get_platform_for_driver,
)

# ==============================================================================
# OPERATION TYPE TESTS
# ==============================================================================


class TestOperationType:
    """Test operation type enum."""

    def test_all_operations_defined(self) -> None:
        """All expected operations should be defined."""
        expected = {"backup", "push", "command", "get_facts", "get_interfaces"}
        actual = {op.value for op in OperationType}
        assert expected == actual


# ==============================================================================
# DRIVER SELECTION TESTS
# ==============================================================================


class TestVendorDriverFactory:
    """Test VendorDriverFactory class."""

    # -------------------------------------------------------------------------
    # NAPALM-Preferred Vendors
    # -------------------------------------------------------------------------

    def test_cisco_ios_uses_napalm_for_backup(self) -> None:
        """Cisco IOS should use NAPALM for backup operations."""
        info = VendorDriverFactory.get_driver_info("cisco_ios", OperationType.BACKUP)
        assert info["driver"] == "napalm"
        assert info["platform"] == "ios"

    def test_mikrotik_uses_napalm_for_backup(self) -> None:
        """MikroTik should use NAPALM for backup."""
        info = VendorDriverFactory.get_driver_info("mikrotik", OperationType.BACKUP)
        assert info["driver"] == "napalm"
        assert info["platform"] == "ros"

    def test_juniper_uses_napalm(self) -> None:
        """Juniper should use NAPALM."""
        info = VendorDriverFactory.get_driver_info("juniper", OperationType.BACKUP)
        assert info["driver"] == "napalm"
        assert info["platform"] == "junos"

    # -------------------------------------------------------------------------
    # Netmiko-Preferred Vendors
    # -------------------------------------------------------------------------

    def test_ruijie_uses_netmiko(self) -> None:
        """Ruijie should always use Netmiko (native driver)."""
        info = VendorDriverFactory.get_driver_info("ruijie", OperationType.BACKUP)
        assert info["driver"] == "netmiko"
        assert info["platform"] == "ruijie_os"

    def test_netgear_uses_netmiko(self) -> None:
        """Netgear should use Netmiko ProSafe driver."""
        info = VendorDriverFactory.get_driver_info("netgear", OperationType.BACKUP)
        assert info["driver"] == "netmiko"
        assert info["platform"] == "netgear_prosafe_ssh"

    def test_ubiquiti_uses_netmiko(self) -> None:
        """Ubiquiti should use Netmiko."""
        info = VendorDriverFactory.get_driver_info("ubiquiti", OperationType.BACKUP)
        assert info["driver"] == "netmiko"
        assert info["platform"] == "ubiquiti_unifiswitch_ssh"

    def test_ubiquiti_udm_uses_linux_driver(self) -> None:
        """UniFi Dream Machine should use linux driver."""
        info = VendorDriverFactory.get_driver_info(
            "ubiquiti_udm",
            OperationType.COMMAND,
        )
        assert info["platform"] == "linux"

    # -------------------------------------------------------------------------
    # Command Operations Always Use Netmiko
    # -------------------------------------------------------------------------

    def test_command_always_uses_netmiko(self) -> None:
        """Ad-hoc commands should always use Netmiko."""
        # Even for NAPALM-preferred vendors
        info = VendorDriverFactory.get_driver_info("cisco_ios", OperationType.COMMAND)
        assert info["driver"] == "netmiko"

        info = VendorDriverFactory.get_driver_info("juniper", OperationType.COMMAND)
        assert info["driver"] == "netmiko"

    # -------------------------------------------------------------------------
    # Unknown Vendors
    # -------------------------------------------------------------------------

    def test_unknown_vendor_uses_generic(self) -> None:
        """Unknown vendor should fall back to generic."""
        info = VendorDriverFactory.get_driver_info(
            "unknown_vendor",
            OperationType.BACKUP,
        )
        assert info["driver"] == "netmiko"
        assert info["platform"] == "linux"

    # -------------------------------------------------------------------------
    # Extras
    # -------------------------------------------------------------------------

    def test_netmiko_includes_timeout_extras(self) -> None:
        """Netmiko connections should include timeout settings."""
        info = VendorDriverFactory.get_driver_info("ruijie", OperationType.BACKUP)
        assert "timeout" in info["extras"]
        assert info["extras"]["timeout"] == 30

    def test_napalm_includes_timeout_extras(self) -> None:
        """NAPALM connections should include timeout settings."""
        info = VendorDriverFactory.get_driver_info("cisco_ios", OperationType.BACKUP)
        assert "timeout" in info["extras"]
        assert info["extras"]["timeout"] == 60


# ==============================================================================
# HELPER FUNCTION TESTS
# ==============================================================================


class TestIsNapalmSupported:
    """Test NAPALM support check."""

    def test_cisco_is_napalm_supported(self) -> None:
        """Cisco should be NAPALM supported."""
        assert VendorDriverFactory.is_napalm_supported("cisco_ios") is True
        assert VendorDriverFactory.is_napalm_supported("cisco_nxos") is True

    def test_ruijie_not_napalm_supported(self) -> None:
        """Ruijie should not be NAPALM supported."""
        assert VendorDriverFactory.is_napalm_supported("ruijie") is False

    def test_netgear_not_napalm_supported(self) -> None:
        """Netgear should not be NAPALM supported."""
        assert VendorDriverFactory.is_napalm_supported("netgear") is False


class TestGetPlatforms:
    """Test platform getter functions."""

    def test_get_napalm_platform(self) -> None:
        """Get correct NAPALM platform."""
        assert VendorDriverFactory.get_napalm_platform("cisco_ios") == "ios"
        assert VendorDriverFactory.get_napalm_platform("mikrotik") == "ros"

    def test_get_netmiko_platform(self) -> None:
        """Get correct Netmiko platform."""
        assert VendorDriverFactory.get_netmiko_platform("ruijie") == "ruijie_os"
        assert (
            VendorDriverFactory.get_netmiko_platform("netgear") == "netgear_prosafe_ssh"
        )


class TestConnectionParams:
    """Test connection parameter generation."""

    def test_netmiko_params(self) -> None:
        """Netmiko params should have device_type."""
        params = VendorDriverFactory.get_connection_params(
            vendor="ruijie",
            hostname="192.168.1.1",
            username="admin",
            password="secret",
            operation=OperationType.BACKUP,
        )

        assert params["device_type"] == "ruijie_os"
        assert params["host"] == "192.168.1.1"
        assert params["username"] == "admin"
        assert params["password"] == "secret"

    def test_napalm_params(self) -> None:
        """NAPALM params should have optional_args."""
        params = VendorDriverFactory.get_connection_params(
            vendor="cisco_ios",
            hostname="10.0.0.1",
            username="admin",
            password="cisco123",
            operation=OperationType.BACKUP,
        )

        assert params["hostname"] == "10.0.0.1"
        assert params["username"] == "admin"
        assert "optional_args" in params
        assert params["optional_args"]["port"] == 22


# ==============================================================================
# QUICK HELPER TESTS
# ==============================================================================


class TestGetOptimalDriver:
    """Test get_optimal_driver helper."""

    def test_backup_operation(self) -> None:
        """Backup should respect vendor preference."""
        assert get_optimal_driver("cisco_ios", "backup") == "napalm"
        assert get_optimal_driver("ruijie", "backup") == "netmiko"

    def test_command_operation(self) -> None:
        """Command should always be netmiko."""
        assert get_optimal_driver("cisco_ios", "command") == "netmiko"

    def test_invalid_operation_defaults_to_backup(self) -> None:
        """Invalid operation should default to backup behavior."""
        assert get_optimal_driver("cisco_ios", "invalid_op") == "napalm"


class TestGetPlatformForDriver:
    """Test get_platform_for_driver helper."""

    def test_get_platforms(self) -> None:
        """Should return correct platform for driver."""
        assert get_platform_for_driver("ruijie", "netmiko") == "ruijie_os"
        assert get_platform_for_driver("cisco_ios", "napalm") == "ios"
        assert get_platform_for_driver("unknown", "netmiko") == "linux"
