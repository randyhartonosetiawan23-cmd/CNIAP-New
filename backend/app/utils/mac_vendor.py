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
        """Look up vendor by MAC address."""
        self._init()  # Keep this for lazy initialization
        if not self._mac_lookup:
            return "Unknown"

        try:
            vendor = self._mac_lookup.lookup(mac_address)
            return vendor if vendor else "Unknown"
        except (KeyError, ValueError, IndexError) as e:
            logger.debug("mac lookup failed", mac=mac_address, error=str(e))
            return "Unknown"
        except RuntimeError as e:
            # Fallback for unexpected library errors
            logger.warning("unexpected mac lookup error", mac=mac_address, error=str(e))
            return "Unknown"
        except Exception as e:
            # Catch mac_vendor_lookup.InvalidMacError and other library-specific exceptions
            logger.debug("mac lookup invalid address", mac=mac_address, error=str(e))
            return "Unknown"

    def get_vendor_confidence(self, mac_address: str) -> tuple[str, float]:
        """Get vendor and confidence score."""
        self._init()  # Keep this for lazy initialization
        if not self._mac_lookup:
            return ("Unknown", 0.0)

        try:
            vendor = self.lookup(mac_address)
        except Exception:
            return ("Unknown", 0.0)
        else:
            if vendor and vendor != "Unknown":
                return (vendor, 0.9)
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
    return _lookup.get_vendor_confidence(mac_address)


def get_device_type_hint(vendor: str) -> str:
    """
    Infer device type from vendor name.

    Returns standard device type string based on common vendor patterns.
    """
    v = vendor.lower()

    # Common vendor mappings
    vendor_map = {
        "apple": "Mobile Device",
        "samsung": "Mobile Device",
        "xiaomi": "Mobile Device",
        "oppo": "Mobile Device",
        "vivo": "Mobile Device",
        "huawei": "Mobile Device",
        "dell": "Computer",
        "hp": "Computer",
        "lenovo": "Computer",
        "asus": "Computer",
        "acer": "Computer",
        "intel": "Computer",
        "vmware": "Virtual Machine",
        "microsoft": "Virtual Machine",
        "parallels": "Virtual Machine",
        "cisco": "Network Equipment",
        "juniper": "Network Equipment",
        "arista": "Network Equipment",
        "mikrotik": "Network Equipment",
        "ubiquiti": "Network Equipment",
        "tp-link": "Network Equipment",
        "d-link": "Network Equipment",
        "netgear": "Network Equipment",
        "linksys": "Network Equipment",
        "epson": "Printer",
        "canon": "Printer",
        "brother": "Printer",
        "xerox": "Printer",
        "raspberry": "IoT Device",
        "espressif": "IoT Device",
        "arduino": "IoT Device",
        "philips": "Smart Home",
        "nest": "Smart Home",
        "ring": "Smart Home",
        "sonos": "Smart Home",
    }

    # Check exact matches first
    for key, type_hint in vendor_map.items():
        if key in v:
            return type_hint

    return "Unknown"
