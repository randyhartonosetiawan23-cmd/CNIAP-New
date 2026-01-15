"""
Device Fingerprinting Service.

[ML] Classification of device types based on OUI and Hostnames.
[UPGRADE] Uses mac-vendor-lookup for comprehensive OUI database.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, ClassVar

from structlog import get_logger

logger = get_logger("ml.fingerprinting")


@dataclass
class DeviceFingerprint:
    mac_address: str
    vendor: str
    device_type: str
    confidence: float


class FingerprintingService:
    """
    Service for identifying device types and vendors.

    [UPGRADE] Uses mac-vendor-lookup for 50,000+ manufacturer database.
    Falls back to static OUI map if library unavailable.
    """

    # Fallback OUI Prefixes (used if mac-vendor-lookup unavailable)
    OUI_MAP: ClassVar[dict[str, str]] = {
        "00:0C:29": "VMware",
        "00:50:56": "VMware",
        "DC:A6:32": "Raspberry Pi",
        "B8:27:EB": "Raspberry Pi",
        "00:1A:11": "Google",
        "F0:9E:63": "Apple",
        "BC:92:6B": "Apple",
        "88:E9:FE": "Apple",
        "00:17:88": "Philips",  # Hue
        "AC:CF:5C": "Espressif",  # ESP8266/ESP32
        "B4:E6:2D": "TP-Link",
        "00:1F:5B": "D-Link",
    }

    PATTERNS: ClassVar[list[tuple[str, str, str]]] = [
        (r"android", "Mobile", "Android"),
        (r"iphone", "Mobile", "Apple"),
        (r"ipad", "Tablet", "Apple"),
        (r"macbook", "Laptop", "Apple"),
        (r"desktop", "Desktop", "Generic"),
        (r"win", "Desktop", "Windows"),
        (r"printer", "IoT", "Printer"),
        (r"camera", "IoT", "Camera"),
        (r"tv", "IoT", "Smart TV"),
        (r"esp", "IoT", "ESP Device"),
        (r"raspberry", "IoT", "Raspberry Pi"),
    ]

    def __init__(self) -> None:
        self._mac_lookup: Any = None
        self._mac_lookup_initialized = False

    def _init_mac_lookup(self) -> None:
        """Lazy initialize mac-vendor-lookup to avoid event loop issues at import time."""
        if self._mac_lookup_initialized:
            return
        self._mac_lookup_initialized = True

        try:
            from mac_vendor_lookup import MacLookup

            self._mac_lookup = MacLookup()
            # [PERF] Update database on first use (cached locally)
            try:
                self._mac_lookup.update_vendors()
            except Exception as e:
                logger.debug("mac-vendor-lookup update skipped", reason=str(e))
            logger.info("mac-vendor-lookup initialized (50,000+ manufacturers)")
        except ImportError:
            logger.warning("mac-vendor-lookup not found. Using static OUI fallback.")
        except Exception as e:
            logger.warning("mac-vendor-lookup init failed", error=str(e))

    def _lookup_vendor(self, mac_address: str) -> tuple[str, float]:
        """
        Look up vendor from MAC address.

        Returns: (vendor_name, confidence_score)
        """
        # Lazy init on first use
        self._init_mac_lookup()

        if self._mac_lookup:
            try:
                vendor = self._mac_lookup.lookup(mac_address)
                if vendor:
                    return (vendor, 0.9)  # High confidence from official database
            except Exception as e:
                logger.debug("mac-vendor-lookup failed", mac=mac_address, error=str(e))

        # Fallback to static map
        mac_prefix = mac_address[:8].upper()
        if mac_prefix in self.OUI_MAP:
            return (self.OUI_MAP[mac_prefix], 0.5)  # Lower confidence

        return ("Unknown", 0.0)

    def fingerprint_device(
        self, mac_address: str, hostname: str | None = None
    ) -> DeviceFingerprint:
        """
        Identify device based on MAC and Hostname.
        """
        vendor, confidence = self._lookup_vendor(mac_address)
        device_type = "Unknown"

        # Infer device type from vendor
        if vendor != "Unknown":
            vendor_lower = vendor.lower()
            if "apple" in vendor_lower:
                device_type = "Apple Device"
            elif "raspberry" in vendor_lower:
                device_type = "IoT"
            elif "espressif" in vendor_lower:
                device_type = "IoT"
            elif "vmware" in vendor_lower:
                device_type = "Virtual Machine"
            elif any(x in vendor_lower for x in ["tp-link", "d-link", "netgear"]):
                device_type = "Network Equipment"

        # Hostname Heuristics (can override/refine)
        if hostname:
            hostname_lower = hostname.lower()
            for pattern, dtype, detected_vendor in self.PATTERNS:
                if re.search(pattern, hostname_lower):
                    device_type = dtype
                    if vendor == "Unknown":
                        vendor = detected_vendor
                    confidence = min(confidence + 0.3, 1.0)
                    break

        if confidence == 0.0:
            confidence = 0.1  # Low confidence default

        return DeviceFingerprint(
            mac_address=mac_address,
            vendor=vendor,
            device_type=device_type,
            confidence=round(min(confidence, 1.0), 2),
        )

    def identify_all(self, devices: list[dict]) -> list[DeviceFingerprint]:
        return [
            self.fingerprint_device(d["mac_address"], d.get("hostname"))
            for d in devices
        ]


fingerprinting_service = FingerprintingService()
