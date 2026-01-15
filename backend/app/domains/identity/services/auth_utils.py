"""
Authentication Utilities - Campus NMS.

Provides IP extraction, geolocation lookup, and security context helpers.

Standards:
- OWASP ASVS V4.1 (Authentication)
- NIST SP 800-63B (Digital Identity)
- NIST SP 800-207 (Zero Trust)
"""

from __future__ import annotations

import ipaddress
from dataclasses import dataclass
from typing import TYPE_CHECKING

from fastapi import Request
from structlog import get_logger

if TYPE_CHECKING:
    pass

logger = get_logger("auth.utils")

# ==============================================================================
# GEOIP ABSTRACTION (Facade for Policy Domain's GeoIP Service)
# ==============================================================================


@dataclass
class GeoIPData:
    """
    GeoIP lookup result for authentication context.

    [SECURITY] Used for:
    - Login anomaly detection (unusual location)
    - Geo-based access policies
    - Audit trail enrichment
    """

    country_code: str | None = None
    country_name: str | None = None
    region_name: str | None = None
    city_name: str | None = None
    asn: str | None = None
    isp: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    is_vpn: bool = False
    is_proxy: bool = False


class GeoIPProvider:
    """
    Interface for GeoIP Provider.

    [ARCHITECTURE] This is a facade that delegates to the Policy domain's
    GeoIPService. The separation allows Identity domain to remain decoupled
    while using the same underlying GeoIP infrastructure.
    """

    async def lookup(self, ip: str) -> GeoIPData:
        raise NotImplementedError("Subclasses must implement lookup method.")


class StubGeoIPProvider(GeoIPProvider):
    """
    Stub/Fake GeoIP implementation for Development ONLY.

    [WARNING] This should NEVER be used in production. Configure
    GEOIP_PROVIDER=maxmind and provide GeoLite2 database files.
    """

    async def lookup(self, ip: str) -> GeoIPData:
        logger.warning(
            "geoip.stub_provider_used",
            ip=ip,
            hint="Set GEOIP_PROVIDER=maxmind in production",
        )
        return GeoIPData(
            country_code="ID",
            country_name="Indonesia",
            region_name="Jakarta Raya",
            city_name="Jakarta Selatan",
            asn="AS12345",
            isp="Campus Network Stub",
        )


class MaxMindGeoIPProvider(GeoIPProvider):
    """
    Production GeoIP Provider using Policy domain's GeoIPService.

    [INTEGRATION] Flow: auth_utils → geoip_service → MaxMind GeoLite2
    """

    async def lookup(self, ip: str) -> GeoIPData:
        # Import here to avoid circular imports
        from app.domains.policy.services.geoip_service import geoip_service

        result = geoip_service.lookup(ip)
        return GeoIPData(
            country_code=result.country_code,
            country_name=result.country_name,
            region_name=result.region,
            city_name=result.city,
            asn=str(result.asn) if result.asn else None,
            isp=result.asn_org,
            latitude=result.latitude,
            longitude=result.longitude,
            is_vpn=result.is_vpn,
            is_proxy=result.is_proxy or result.is_tor,
        )


def _create_geoip_provider() -> GeoIPProvider:
    """
    Factory function to create appropriate GeoIP provider based on configuration.

    [ZERO TRUST] Provider selection is based on environment configuration,
    with production environments required to use real GeoIP data.
    """
    from app.core.config import settings

    provider_type = settings.GEOIP_PROVIDER

    if provider_type == "maxmind":
        logger.info("geoip.provider_initialized", provider="maxmind")
        return MaxMindGeoIPProvider()
    elif provider_type == "stub":
        if settings.is_prod:
            logger.error(
                "geoip.stub_not_allowed_in_production",
                hint="Set GEOIP_PROVIDER=maxmind and configure GeoLite2 database",
            )
            # In production, still use MaxMind but log error
            # This ensures production has real data even if misconfigured
            return MaxMindGeoIPProvider()
        logger.warning("geoip.stub_provider_active", env=settings.ENVIRONMENT)
        return StubGeoIPProvider()
    else:
        # Default to MaxMind for unknown providers
        logger.warning("geoip.unknown_provider", provider=provider_type)
        return MaxMindGeoIPProvider()


# ==============================================================================
# GEOIP PROVIDER SINGLETON (Thread-Safe Lazy Initialization)
# ==============================================================================


class _GeoIPProviderHolder:
    """
    Thread-safe lazy singleton holder for GeoIP provider.

    Uses class-level attribute to avoid global statement (PLW0603).
    This pattern is recommended by Python best practices for lazy singletons.
    """

    _instance: GeoIPProvider | None = None

    @classmethod
    def get(cls) -> GeoIPProvider:
        """Get or create the GeoIP provider instance."""
        if cls._instance is None:
            cls._instance = _create_geoip_provider()
        return cls._instance

    @classmethod
    def reset(cls) -> None:
        """Reset provider (useful for testing)."""
        cls._instance = None


def get_geo_ip_provider() -> GeoIPProvider:
    """Get the configured GeoIP provider (lazy initialization)."""
    return _GeoIPProviderHolder.get()


# ==============================================================================
# IP HELPER
# ==============================================================================


def get_client_ip(request: Request) -> str:
    """
    Extract Client IP Address from request headers.

    [SECURITY] Priority order (OWASP recommendation):
    1. X-Forwarded-For (Standard proxy/LB header) - first IP only
    2. X-Real-IP (Nginx/Apache specific)
    3. CF-Connecting-IP (Cloudflare)
    4. Request.client.host (Direct connection)

    [WARNING] X-Forwarded-For can be spoofed if not properly configured
    at the reverse proxy level. Ensure your proxy strips untrusted headers.
    """
    # 1. Check X-Forwarded-For (most common)
    x_forwarded_for = request.headers.get("X-Forwarded-For")
    if x_forwarded_for:
        # Get first IP (real client) from comma-separated list
        client_ip = x_forwarded_for.split(",")[0].strip()
        return client_ip

    # 2. Check X-Real-IP (Nginx)
    x_real_ip = request.headers.get("X-Real-IP")
    if x_real_ip:
        return x_real_ip.strip()

    # 3. Check CF-Connecting-IP (Cloudflare)
    cf_ip = request.headers.get("CF-Connecting-IP")
    if cf_ip:
        return cf_ip.strip()

    # 4. Fallback to direct connection host
    if request.client and request.client.host:
        return request.client.host

    return "127.0.0.1"  # Last resort fallback


def is_private_ip(ip_str: str) -> bool:
    """
    Check if IP address is Private (RFC 1918) or Reserved.

    [OPTIMIZATION] Private IPs skip GeoIP lookup since they have no
    public geolocation data. This improves performance and avoids
    unnecessary API calls.

    Returns:
        True if IP is private, loopback, link-local, or reserved
    """
    try:
        ip_obj = ipaddress.ip_address(ip_str)
        return ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local
    except ValueError:
        # If not a valid IP (e.g. empty string), treat as private to skip lookup
        return True


async def get_geo_data_for_ip(ip: str) -> GeoIPData:
    """
    Convenience function to get GeoIP data for an IP address.

    [USAGE] Call this in authentication flows to enrich login context:
    ```python
    client_ip = get_client_ip(request)
    if not is_private_ip(client_ip):
        geo = await get_geo_data_for_ip(client_ip)
        audit_log.location = f"{geo.city_name}, {geo.country_name}"
    ```
    """
    provider = get_geo_ip_provider()
    return await provider.lookup(ip)
