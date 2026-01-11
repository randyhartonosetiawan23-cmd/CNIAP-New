"""
MAC Vendor Lookup Utility.

[PERF] Centralized vendor lookup using mac-vendor-lookup library.
[FALLBACK] Returns "Unknown" if library unavailable or lookup fails.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Any

from structlog import get_logger

logger = get_logger("utils.mac_vendor")


class _MacVendorLookup:
    """Singleton class for MAC vendor lookup (avoids global variables)."""

    def __init__(self) -> None:
        self._mac_lookup: Any = None
        self._initialized: bool = False

    def _init(self) -> None:
        """Initialize mac-vendor-lookup library lazily."""
        if self._initialized:
            return

        self._initialized = True

        try:
            from mac_vendor_lookup import MacLookup

            self._mac_lookup = MacLookup()
            try:
                self._mac_lookup.update_vendors()
            except Exception as e:
                logger.debug("mac-vendor-lookup update skipped", reason=str(e))
            logger.info("mac-vendor-lookup initialized")
        except ImportError:
            logger.warning("mac-vendor-lookup not installed, vendor lookup disabled")
            self._mac_lookup = None

    def lookup(self, mac_address: str) -> str:
        """Get vendor name for MAC address."""
        self._init()

        if self._mac_lookup is None:
            return "Unknown"

        try:
            vendor = self._mac_lookup.lookup(mac_address)
            return vendor if vendor else "Unknown"
        except Exception as e:
            logger.debug("mac lookup failed", mac=mac_address, error=str(e))
            return "Unknown"

    def lookup_with_confidence(self, mac_address: str) -> tuple[str, float]:
        """Get vendor name and confidence score."""
        self._init()

        if self._mac_lookup is None:
            return ("Unknown", 0.0)

        try:
            vendor = self._mac_lookup.lookup(mac_address)
            if vendor:
                return (vendor, 0.9)
        except Exception as e:
            logger.debug("mac lookup failed", mac=mac_address, error=str(e))

        return ("Unknown", 0.0)


# Singleton instance
_lookup = _MacVendorLookup()


@lru_cache(maxsize=1024)
def get_mac_vendor(mac_address: str) -> str:
    """
    Get vendor name for a MAC address.

    [PERF] Results are cached (LRU, 1024 entries).

    Args:
        mac_address: MAC address in any common format

    Returns:
        Vendor name or "Unknown"
    """
    return _lookup.lookup(mac_address)


def get_mac_vendor_with_confidence(mac_address: str) -> tuple[str, float]:
    """
    Get vendor name and confidence score.

    Args:
        mac_address: MAC address

    Returns:
        Tuple of (vendor_name, confidence: 0.0-1.0)
    """
    return _lookup.lookup_with_confidence(mac_address)


def get_device_type_hint(vendor: str) -> str:
    """
    Infer device type from vendor name.

    Args:
        vendor: Vendor name from lookup

    Returns:
        Inferred device type
    """
    vendor_lower = vendor.lower()

    # Network Equipment
    if any(
        x in vendor_lower
        for x in ["cisco", "juniper", "arista", "mikrotik", "ubiquiti"]
    ):
        return "Network Equipment"
    if any(
        x in vendor_lower for x in ["tp-link", "d-link", "netgear", "linksys", "huawei"]
    ):
        return "Network Equipment"

    # Mobile Devices
    if any(
        x in vendor_lower
        for x in ["apple", "samsung", "xiaomi", "huawei", "oppo", "vivo"]
    ):
        return "Mobile Device"

    # Computing
    if any(
        x in vendor_lower for x in ["dell", "hp", "lenovo", "asus", "acer", "intel"]
    ):
        return "Computer"
    if any(x in vendor_lower for x in ["vmware", "microsoft", "parallels"]):
        return "Virtual Machine"

    # IoT
    if any(x in vendor_lower for x in ["espressif", "raspberry", "arduino"]):
        return "IoT Device"
    if any(x in vendor_lower for x in ["philips", "nest", "ring", "sonos"]):
        return "Smart Home"

    # Printers
    if any(x in vendor_lower for x in ["canon", "epson", "brother", "xerox"]):
        return "Printer"

    return "Unknown"
