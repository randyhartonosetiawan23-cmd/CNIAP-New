from __future__ import annotations

import ipaddress
from dataclasses import dataclass

from fastapi import Request

# ==============================================================================
# GEOIP ABSTRACTION
# ==============================================================================


@dataclass
class GeoIPData:
    country_code: str | None = None
    country_name: str | None = None
    region_name: str | None = None
    city_name: str | None = None
    asn: str | None = None
    isp: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class GeoIPProvider:
    """Interface for GeoIP Provider (can be swapped with MaxMind, IPStack, etc)."""

    async def lookup(self, ip: str) -> GeoIPData:
        raise NotImplementedError("Subclasses must implement lookup method.")


class StubGeoIPProvider(GeoIPProvider):
    """Stub/Fake implementation for Development or fallback."""

    async def lookup(self, ip: str) -> GeoIPData:
        # Simulate static data (e.g. local IP considered as Indonesia)
        return GeoIPData(
            country_code="ID",
            country_name="Indonesia",
            region_name="Jakarta Raya",
            city_name="Jakarta Selatan",
            asn="AS12345",
            isp="Campus Network Stub",
        )


# Global Instance (Dependency Injection candidate)
geo_ip_provider = StubGeoIPProvider()


# ==============================================================================
# IP HELPER
# ==============================================================================


def get_client_ip(request: Request) -> str:
    """
    Extract Client IP Address regarding Proxy Headers.
    Priority order:
    1. X-Forwarded-For (Standard proxy/LB header)
    2. X-Real-IP (Nginx/Apache specific)
    3. Request.client.host (Direct connection)
    """
    # 1. Check X-Forwarded-For
    x_forwarded_for = request.headers.get("X-Forwarded-For")
    if x_forwarded_for:
        # Get first IP (real client) from comma-separated list
        client_ip = x_forwarded_for.split(",")[0].strip()
        return client_ip

    # 2. Check X-Real-IP
    x_real_ip = request.headers.get("X-Real-IP")
    if x_real_ip:
        return x_real_ip.strip()

    # 3. Fallback to direct connection host
    if request.client and request.client.host:
        return request.client.host

    return "127.0.0.1"  # Last resort fallback if not detected


def is_private_ip(ip_str: str) -> bool:
    """
    Check if IP address is Private (LAN/Local) or Public.
    Uses Python's built-in ipaddress library.
    """
    try:
        ip_obj = ipaddress.ip_address(ip_str)
        return ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local
    except ValueError:
        # If not a valid IP (e.g. empty string), treat as private to skip lookup
        return True
