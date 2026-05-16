# [2026-05-12] Antigravity
# CHANGE  : Enhanced DeviceIntelligenceService with device type classification
# REASON  : Support NOC-grade device inventory by classifying MACs into AP, IoT, Phone, Laptop, PC etc.
# IMPACT  : RADIUS diagnostic telemetry, Hotspot device inventory
# REF     : NOC-DEVICE-INTELLIGENCE-V2

import asyncio
import re
from typing import Any, Literal

from mac_vendor_lookup import AsyncMacLookup
from structlog import get_logger

logger = get_logger("radius.intelligence")

# Device type enum for strict typing
DeviceType = Literal["access_point", "iot", "phone", "tablet", "laptop", "pc", "printer", "camera", "unknown"]

# ─── Vendor-to-DeviceType Signature Map ──────────────────────────────────────
# Based on well-known OUI patterns from IEEE and industry knowledge.
# This is a keyword-based heuristic, ordered by specificity.
_VENDOR_DEVICE_SIGNATURES: list[tuple[list[str], DeviceType]] = [
    # Access Points & Routers
    (["mikrotik", "routerboard", "ubiquiti", "ruckus", "aruba", "cisco meraki", "engenius", "cambium",
      "tp-link eap", "zyxel", "netgear ap", "peplink", "aerohive", "fortinet", "cradlepoint"], "access_point"),
    # IoT & Embedded
    (["espressif", "espressif inc", "raspberry pi", "arduino", "nordic semi", "microchip", "texas instruments",
      "silicon labs", "hisilicon", "realtek semi", "seeed studio"], "iot"),
    # IP Cameras
    (["hikvision", "dahua", "axis comm", "hanwha", "vivotek", "reolink", "amcrest", "uniview",
      "bosch security", "pelco"], "camera"),
    # Printers
    (["canon", "seiko epson", "hp inc", "hewlett packard", "brother", "xerox", "lexmark", "ricoh",
      "kyocera", "konica minolta"], "printer"),
    # Phones (mobile)
    (["apple", "samsung electronics", "huawei", "xiaomi", "oppo", "vivo", "oneplus", "google",
      "lg electronics", "motorola", "sony mobile", "nokia"], "phone"),
    # Tablets (overlapping with phones, more specific keywords)
    (["amazon kindle", "amazon technologies", "lenovo tab", "samsung tablet"], "tablet"),
    # Laptops
    (["dell", "hewlett-packard", "acer", "lenovo", "asus", "toshiba", "alienware", "razer",
      "microsoft surface", "panasonic"], "laptop"),
    # Desktop / PC
    (["intel corporate", "asustek", "gigabyte", "msi", "asrock", "super micro"], "pc"),
]

# ─── Locally Administered MAC Detection ──────────────────────────────────────
def _is_randomized_mac(mac: str) -> bool:
    """Detect if a MAC is locally administered (random/private)."""
    try:
        # Second character of first octet determines L/A bit
        first_byte = int(mac.split(":", maxsplit=1)[0], 16)
        return bool(first_byte & 0x02)
    except (ValueError, IndexError):
        return False


def _classify_from_vendor(vendor: str) -> DeviceType:
    """Classify device type from vendor name using signature lookup."""
    vendor_lower = vendor.lower()
    for keywords, device_type in _VENDOR_DEVICE_SIGNATURES:
        for kw in keywords:
            if kw.lower() in vendor_lower:
                return device_type
    return "unknown"


# ─── Service Class ────────────────────────────────────────────────────────────
class DeviceIntelligenceService:
    """Service for identifying device vendors and classifying device types."""

    def __init__(self) -> None:
        self._mac_lookup = AsyncMacLookup()
        self._initialization_lock = asyncio.Lock()
        self._initialized = False
        self._vendor_cache: dict[str, str] = {}

    async def _ensure_initialized(self) -> None:
        """Initialize MAC OUI database (lazy, double-checked locking)."""
        if self._initialized:
            return

        async with self._initialization_lock:
            if self._initialized:
                return
            try:
                # [2026-05-12] Antigravity
                # CHANGE  : Use update_vendors() to ensure the OUI DB is always current
                # REASON  : Avoid stale local cache; download from IEEE on startup
                # IMPACT  : Slightly slower startup but comprehensive results
                # REF     : DIAGNOSTIC-MAC-UPDATE-V2
                await self._mac_lookup.update_vendors()
                self._initialized = True
                logger.info("device_intelligence.initialized")
            except Exception as e:
                logger.warning("device_intelligence.init_failed_soft", error=str(e))
                # Mark as initialized to prevent endless retries; lookups will return "Unknown Vendor"
                self._initialized = True

    async def lookup_vendor(self, mac_address: str) -> str:
        """Find vendor name for a given MAC address (cached)."""
        if not mac_address or mac_address == "00:00:00:00:00:00":
            return "Unknown"

        # Normalize MAC format to uppercase colon-separated
        normalized = self._normalize_mac(mac_address)
        if not normalized:
            return "Unknown"

        # Cache check
        if normalized in self._vendor_cache:
            return self._vendor_cache[normalized]

        await self._ensure_initialized()
        try:
            vendor = await self._mac_lookup.lookup(normalized)
        except Exception:
            vendor = "Unknown Vendor"

        self._vendor_cache[normalized] = vendor
        return vendor

    async def classify_device(self, mac_address: str, db_session: Any = None) -> dict[str, Any]:
        """Full device intelligence profile including vendor, device type, and hostname.

        Args:
            mac_address: The MAC address to identify
            db_session: Optional SQLAlchemy/SQLModel session for DB-backed intelligence
        """
        # [2026-05-12] Antigravity
        # CHANGE  : Added DB lookup for hostnames and OS intelligence
        # REASON  : DHCP logs provide the "Device Nickname" (hostname) which is better than just a vendor name
        # IMPACT  : RADIUS user forensics, hotspot device inventory
        # REF     : NOC-DEVICE-IDENTITY-V1

        is_randomized = _is_randomized_mac(mac_address)
        vendor = await self.lookup_vendor(mac_address)
        device_type: DeviceType = _classify_from_vendor(vendor) if not is_randomized else "phone"

        hostname = None
        os_info = {"family": None, "flavor": None}

        # ─── Database-backed Intelligence (Hostname & OS) ─────────────────────
        if db_session:
            try:
                # Late import to avoid circular dependencies
                from sqlmodel import select

                from app.domains.radius.models.radius_models import DeviceFingerprint

                normalized = self._normalize_mac(mac_address)
                stmt = select(DeviceFingerprint).where(DeviceFingerprint.mac == normalized)
                result = await db_session.execute(stmt)
                fingerprint = result.scalar_one_or_none()

                if fingerprint:
                    hostname = fingerprint.hostname
                    if fingerprint.os_family:
                        os_info["family"] = fingerprint.os_family
                        os_info["flavor"] = fingerprint.os_flavor
            except Exception as e:
                logger.warning("device_intelligence.db_lookup_failed", error=str(e))

        # Heuristic OS detection if DB has no os_family but has hostname
        if hostname and not os_info["family"]:
            h_lower = hostname.lower()
            if "iphone" in h_lower or "ipad" in h_lower:
                os_info["family"] = "iOS"
            elif "android" in h_lower:
                os_info["family"] = "Android"
            elif "windows" in h_lower or "desktop-" in h_lower:
                os_info["family"] = "Windows"
            elif "macbook" in h_lower:
                os_info["family"] = "macOS"

        # Locally administered MACs are almost always modern Android/iOS with MAC randomization
        if is_randomized and device_type == "unknown":
            device_type = "phone"

        icon_map: dict[DeviceType, str] = {
            "access_point": "wifi",
            "iot": "cpu",
            "phone": "smartphone",
            "tablet": "tablet",
            "laptop": "laptop",
            "pc": "monitor",
            "printer": "printer",
            "camera": "camera",
            "unknown": "help-circle",
        }

        # Override device type if hostname gives a strong hint
        if hostname:
            h_lower = hostname.lower()
            if "tv" in h_lower or "camera" in h_lower:
                if "camera" in h_lower:
                    device_type = "camera"
                else:
                    device_type = "iot"

        return {
            "mac": mac_address,
            "vendor": vendor,
            "hostname": hostname,
            "os": os_info,
            "device_type": device_type,
            "is_randomized": is_randomized,
            "icon": icon_map.get(device_type, "help-circle"),
        }

    @staticmethod
    def _normalize_mac(mac: str) -> str:
        """Normalize MAC to uppercase colon-separated format."""
        # Strip non-hex characters and reformat
        clean = re.sub(r"[^0-9a-fA-F]", "", mac)
        if len(clean) != 12:
            return ""
        return ":".join(clean[i : i + 2].upper() for i in range(0, 12, 2))


device_intelligence_service = DeviceIntelligenceService()
