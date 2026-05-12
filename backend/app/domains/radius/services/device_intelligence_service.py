# [2026-05-11] Antigravity
# CHANGE  : Created DeviceIntelligenceService for MAC OUI lookups
# REASON  : Implement Smart Device Discovery as requested by USER
# IMPACT  : RADIUS diagnostic telemetry
# REF     : NOC-OPERATIONAL-REDESIGN

import asyncio

from mac_vendor_lookup import AsyncMacLookup
from structlog import get_logger

logger = get_logger("radius.intelligence")

class DeviceIntelligenceService:
    """Service for identifying device types and vendors."""

    def __init__(self):
        self._mac_lookup = AsyncMacLookup()
        self._initialization_lock = asyncio.Lock()
        self._initialized = False

    async def _ensure_initialized(self) -> None:
        """Initialize MAC OUI database if not already done."""
        if self._initialized:
            return

        async with self._initialization_lock:
            if self._initialized:
                return
            try:
                # mac_vendor_lookup downloads OUI list on first use if not present
                # In production, we should ideally have this pre-loaded
                await self._mac_lookup.load_vendors()
                self._initialized = True
                logger.info("device_intelligence.initialized", vendor_count=len(self._mac_lookup.vendors))
            except Exception as e:
                logger.exception("device_intelligence.initialization_failed", error=str(e))

    async def lookup_vendor(self, mac_address: str) -> str:
        """Find vendor name for a given MAC address."""
        if not mac_address or mac_address == "00:00:00:00:00:00":
            return "Unknown"

        await self._ensure_initialized()
        try:
            return await self._mac_lookup.lookup(mac_address)
        except Exception:
            # Silently fail for unknown OUIs to keep the UI clean
            return "Unknown Vendor"

device_intelligence_service = DeviceIntelligenceService()
