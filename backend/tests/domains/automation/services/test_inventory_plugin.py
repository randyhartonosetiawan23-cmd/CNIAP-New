"""
Unit tests for inventory_plugin.py.

Tests:
- Vendor platform mapping
- PostgresInventory loading
- Host generation from mock DB data
"""

from __future__ import annotations

from app.domains.automation.services.inventory_plugin import (
    VENDOR_PLATFORM_MAP,
    PostgresInventory,
    get_platform,
    load_inventory_from_db,
)

# ==============================================================================
# VENDOR PLATFORM MAPPING TESTS
# ==============================================================================


class TestVendorPlatformMap:
    """Test vendor to platform mapping."""

    def test_all_vendors_have_required_keys(self) -> None:
        """Every vendor must have napalm, netmiko, and preferred keys."""
        required_keys = {"napalm", "netmiko", "preferred"}

        for vendor, config in VENDOR_PLATFORM_MAP.items():
            missing = required_keys - set(config.keys())
            assert not missing, f"Vendor '{vendor}' missing keys: {missing}"

    def test_ruijie_uses_netmiko_preferred(self) -> None:
        """Ruijie should prefer Netmiko (native driver)."""
        assert VENDOR_PLATFORM_MAP["ruijie"]["preferred"] == "netmiko"
        assert VENDOR_PLATFORM_MAP["ruijie"]["netmiko"] == "ruijie_os"

    def test_cisco_ios_uses_napalm_preferred(self) -> None:
        """Cisco IOS should prefer NAPALM."""
        assert VENDOR_PLATFORM_MAP["cisco_ios"]["preferred"] == "napalm"
        assert VENDOR_PLATFORM_MAP["cisco_ios"]["napalm"] == "ios"

    def test_ubiquiti_udm_has_extra_shell_command(self) -> None:
        """UniFi Dream Machine needs shell command after SSH."""
        udm = VENDOR_PLATFORM_MAP.get("ubiquiti_udm", {})
        assert udm.get("netmiko") == "linux"
        # Extra is optional but should exist for UDM
        extra = udm.get("extra", {})
        if extra:
            assert "shell_command" in extra

    def test_netgear_uses_prosafe_driver(self) -> None:
        """Netgear should use ProSafe SSH driver."""
        assert VENDOR_PLATFORM_MAP["netgear"]["netmiko"] == "netgear_prosafe_ssh"

    def test_mikrotik_uses_ros_napalm(self) -> None:
        """MikroTik should use NAPALM ros driver."""
        assert VENDOR_PLATFORM_MAP["mikrotik"]["napalm"] == "ros"
        assert VENDOR_PLATFORM_MAP["mikrotik"]["preferred"] == "napalm"

    def test_generic_fallback_to_linux(self) -> None:
        """Generic/unknown vendors should fall back to linux."""
        assert VENDOR_PLATFORM_MAP["generic"]["netmiko"] == "linux"


class TestGetPlatform:
    """Test get_platform helper function."""

    def test_get_napalm_platform(self) -> None:
        """Get NAPALM platform for known vendor."""
        assert get_platform("cisco_ios", "napalm") == "ios"
        assert get_platform("mikrotik", "napalm") == "ros"

    def test_get_netmiko_platform(self) -> None:
        """Get Netmiko platform for known vendor."""
        assert get_platform("ruijie", "netmiko") == "ruijie_os"
        assert get_platform("netgear", "netmiko") == "netgear_prosafe_ssh"

    def test_unknown_vendor_returns_fallback(self) -> None:
        """Unknown vendor should return 'ios' as fallback."""
        assert get_platform("unknown_vendor", "napalm") == "ios"
        assert get_platform("some_random", "netmiko") == "ios"

    def test_case_insensitive(self) -> None:
        """Vendor lookup should be case-insensitive."""
        assert get_platform("CISCO_IOS", "napalm") == "ios"
        assert get_platform("Ruijie", "netmiko") == "ruijie_os"


# ==============================================================================
# POSTGRES INVENTORY TESTS
# ==============================================================================


class TestPostgresInventory:
    """Test PostgresInventory class."""

    def test_empty_inventory(self) -> None:
        """Empty inventory should load without error."""
        inv = PostgresInventory()
        nornir_inv = inv.load()

        assert len(nornir_inv.hosts) == 0
        assert len(nornir_inv.groups) == 0

    def test_inventory_with_hosts(self) -> None:
        """Inventory should create Nornir hosts correctly."""
        hosts = {
            "switch1": {
                "hostname": "192.168.1.1",
                "platform": "ios",
                "username": "admin",
                "password": "secret",
                "groups": [],
            },
            "router1": {
                "hostname": "192.168.1.2",
                "platform": "ros",
                "username": "admin",
                "password": "secret",
                "groups": [],
            },
        }

        inv = PostgresInventory(hosts=hosts)
        nornir_inv = inv.load()

        assert len(nornir_inv.hosts) == 2
        assert "switch1" in nornir_inv.hosts
        assert "router1" in nornir_inv.hosts
        assert nornir_inv.hosts["switch1"].hostname == "192.168.1.1"

    def test_inventory_with_groups(self) -> None:
        """Inventory should assign hosts to groups."""
        groups = {
            "switches": {},
            "routers": {},
        }
        hosts = {
            "sw1": {
                "hostname": "10.0.0.1",
                "groups": ["switches"],
            },
        }

        inv = PostgresInventory(hosts=hosts, groups=groups)
        nornir_inv = inv.load()

        assert "switches" in nornir_inv.groups
        # Host should be in the switches group
        host = nornir_inv.hosts["sw1"]
        assert any(g.name == "switches" for g in host.groups)


# ==============================================================================
# ASYNC INVENTORY LOADER TESTS
# ==============================================================================


class TestLoadInventoryFromDb:
    """Test async inventory loading from database."""

    def test_function_exists(self) -> None:
        """The async loader function should exist and be callable."""
        assert callable(load_inventory_from_db)

    def test_function_is_async(self) -> None:
        """The loader should be an async function."""
        import asyncio

        assert asyncio.iscoroutinefunction(load_inventory_from_db)
