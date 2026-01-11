"""
Vendor Driver Factory for Network Automation.

Auto-selects the optimal driver (NAPALM or Netmiko) based on:
- Vendor type
- Operation type (backup, push, command)
- Device capabilities

Standards:
- CNIAP Zero Trust Architecture
- Performance-first design
"""

from __future__ import annotations

from enum import Enum
from typing import TYPE_CHECKING, Any

from structlog import get_logger

from app.domains.automation.services.inventory_plugin import VENDOR_PLATFORM_MAP

if TYPE_CHECKING:
    pass

logger = get_logger("automation.factory")


# ==============================================================================
# OPERATION TYPES
# ==============================================================================


class OperationType(str, Enum):
    """Types of automation operations."""

    BACKUP = "backup"  # Get running config
    PUSH = "push"  # Push config changes
    COMMAND = "command"  # Run ad-hoc command
    GET_FACTS = "get_facts"  # Get device facts
    GET_INTERFACES = "get_interfaces"  # Get interface info


# ==============================================================================
# DRIVER CAPABILITIES
# ==============================================================================

# Operations that work best with NAPALM (structured data)
NAPALM_PREFERRED_OPS = {
    OperationType.BACKUP,
    OperationType.GET_FACTS,
    OperationType.GET_INTERFACES,
}

# Operations that work best with Netmiko (raw SSH)
NETMIKO_PREFERRED_OPS = {
    OperationType.COMMAND,
}

# Push can use either based on vendor
FLEXIBLE_OPS = {
    OperationType.PUSH,
}


# ==============================================================================
# VENDOR DRIVER FACTORY
# ==============================================================================


class VendorDriverFactory:
    """
    Factory for selecting the optimal driver for each vendor/operation.

    Design Principles:
    - Prefer NAPALM for structured operations (backup, facts)
    - Prefer Netmiko for raw commands and vendors without NAPALM support
    - Always provide fallback options
    """

    @staticmethod
    def get_driver_info(
        vendor: str,
        operation: OperationType = OperationType.BACKUP,
    ) -> dict[str, Any]:
        """
        Get optimal driver configuration for vendor and operation.

        Args:
            vendor: NasVendor enum value (e.g., "ruijie", "cisco_ios")
            operation: Type of operation to perform

        Returns:
            Dict with keys: driver, platform, extras
        """
        vendor_lower = vendor.lower()
        vendor_config = VENDOR_PLATFORM_MAP.get(
            vendor_lower, VENDOR_PLATFORM_MAP["generic"]
        )

        preferred = vendor_config.get("preferred", "napalm")

        # Select driver based on operation and vendor preference
        if operation in NAPALM_PREFERRED_OPS and preferred == "napalm":
            driver = "napalm"
            platform = vendor_config["napalm"]
        elif operation in NETMIKO_PREFERRED_OPS:
            driver = "netmiko"
            platform = vendor_config["netmiko"]
        else:
            # Use vendor's preferred driver
            driver = preferred
            platform = vendor_config[preferred]

        # Build extras for special cases
        extras: dict[str, Any] = {}

        if "extra" in vendor_config:
            extras.update(vendor_config["extra"])

        # Add common extras
        if driver == "netmiko":
            extras.setdefault("timeout", 30)
            extras.setdefault("auth_timeout", 20)
            extras.setdefault("banner_timeout", 15)
        elif driver == "napalm":
            extras.setdefault("timeout", 60)

        result = {
            "driver": driver,
            "platform": platform,
            "extras": extras,
            "vendor": vendor_lower,
        }

        logger.debug(
            "automation.factory.driver_selected",
            vendor=vendor_lower,
            operation=operation.value,
            driver=driver,
            platform=platform,
        )

        return result

    @staticmethod
    def get_napalm_platform(vendor: str) -> str:
        """Get NAPALM platform for vendor."""
        vendor_lower = vendor.lower()
        vendor_config = VENDOR_PLATFORM_MAP.get(
            vendor_lower, VENDOR_PLATFORM_MAP["generic"]
        )
        return vendor_config.get("napalm", "ios")

    @staticmethod
    def get_netmiko_platform(vendor: str) -> str:
        """Get Netmiko platform (device_type) for vendor."""
        vendor_lower = vendor.lower()
        vendor_config = VENDOR_PLATFORM_MAP.get(
            vendor_lower, VENDOR_PLATFORM_MAP["generic"]
        )
        return vendor_config.get("netmiko", "linux")

    @staticmethod
    def is_napalm_supported(vendor: str) -> bool:
        """Check if vendor has good NAPALM support."""
        vendor_lower = vendor.lower()
        vendor_config = VENDOR_PLATFORM_MAP.get(vendor_lower, {})
        return vendor_config.get("preferred") == "napalm"

    @staticmethod
    def get_connection_params(
        vendor: str,
        hostname: str,
        username: str,
        password: str,
        port: int = 22,
        operation: OperationType = OperationType.BACKUP,
    ) -> dict[str, Any]:
        """
        Get complete connection parameters for a device.

        Returns dict suitable for Netmiko or NAPALM connection.
        """
        driver_info = VendorDriverFactory.get_driver_info(vendor, operation)

        if driver_info["driver"] == "netmiko":
            return {
                "device_type": driver_info["platform"],
                "host": hostname,
                "username": username,
                "password": password,
                "port": port,
                **driver_info["extras"],
            }
        else:  # napalm
            return {
                "hostname": hostname,
                "username": username,
                "password": password,
                "optional_args": {
                    "port": port,
                    **driver_info["extras"],
                },
            }


# ==============================================================================
# HELPER FUNCTIONS
# ==============================================================================


def get_optimal_driver(vendor: str, operation: str = "backup") -> str:
    """
    Quick helper to get the optimal driver name.

    Args:
        vendor: Vendor name
        operation: Operation type string

    Returns:
        "napalm" or "netmiko"
    """
    try:
        op = OperationType(operation)
    except ValueError:
        op = OperationType.BACKUP

    info = VendorDriverFactory.get_driver_info(vendor, op)
    return info["driver"]


def get_platform_for_driver(vendor: str, driver: str = "netmiko") -> str:
    """
    Get platform/device_type for specific driver.

    Args:
        vendor: Vendor name
        driver: "napalm" or "netmiko"

    Returns:
        Platform string (e.g., "ruijie_os", "ios")
    """
    vendor_lower = vendor.lower()
    vendor_config = VENDOR_PLATFORM_MAP.get(
        vendor_lower, VENDOR_PLATFORM_MAP["generic"]
    )
    return vendor_config.get(driver, "linux")
