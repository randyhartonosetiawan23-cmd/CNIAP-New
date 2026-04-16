"""
GeoIP Service - CNIAP Enterprise v2.3.0.

Provides geolocation lookup for IP addresses using MaxMind GeoLite2 database.
Supports country, region, city, ASN, and VPN/proxy detection.

Standards:
- NIST SP 800-207 (Zero Trust)
- OWASP ASVS V4.1 (Access Control)
"""


import ipaddress
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from structlog import get_logger

logger = get_logger("service.geoip")

# ==============================================================================
# DATA MODELS
# ==============================================================================


@dataclass(frozen=True)
class GeoIPResult:
    """GeoIP lookup result (Immutable for Caching)."""

    ip: str
    country_code: str | None = None
    country_name: str | None = None
    region: str | None = None
    city: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    asn: int | None = None
    asn_org: str | None = None
    is_vpn: bool = False
    is_proxy: bool = False
    is_tor: bool = False
    is_hosting: bool = False
    confidence: float = 0.0


# ==============================================================================
# KNOWN VPN/PROXY ASN LIST
# ==============================================================================

# ASNs commonly associated with VPN/Proxy services
VPN_PROXY_ASNS = {
    # Major VPN providers
    212238,  # NordVPN
    9009,  # M247 (used by ExpressVPN, NordVPN)
    136787,  # Surfshark
    60068,  # CDN77 (used by various VPNs)
    14618,  # Amazon AWS
    15169,  # Google Cloud
    8075,  # Microsoft Azure
    13335,  # Cloudflare
    16509,  # Amazon AWS
    54113,  # Fastly
    20473,  # Vultr
    14061,  # DigitalOcean
    63949,  # Linode
    # Tor exit nodes ASNs (common)
    47447,
    198605,
    51167,
    60729,
    35913,
    57858,
}

# Known Indonesian ISP ASNs (whitelisted for campus)
INDONESIA_ISPS = {
    7713,  # Telkom Indonesia
    17974,  # Telkomsel
    4795,  # Indosat
    24203,  # XL Axiata
    4761,  # Indosat
    9341,  # Indonesia-IX
    17451,  # BIZNET
    9657,  # Hutchison (Tri)
    131111,  # CBN
    23700,  # Linknet
    38320,  # Maxindo
    45727,  # Media Antar Nusa (MNC)
    55666,  # Moratel
    58480,  # First Media
    45298,  # MyRepublic Indonesia
    135478,  # Smartfren
}


# ==============================================================================
# GEOIP SERVICE
# ==============================================================================


class GeoIPService:
    """
    GeoIP lookup service using MaxMind GeoLite2 or fallback to IP range heuristics.

    Note: For full functionality, download MaxMind GeoLite2-City.mmdb and
    GeoLite2-ASN.mmdb to /data/geoip/ directory.
    """

    def __init__(self) -> None:
        self._city_reader = None
        self._asn_reader = None
        self._initialized = False
        self._init_maxmind()

    def _init_maxmind(self) -> None:
        """Initialize MaxMind GeoIP2 readers if database files exist."""
        try:
            import geoip2.database

            # Check for database files
            city_path = Path("/data/geoip/GeoLite2-City.mmdb")
            asn_path = Path("/data/geoip/GeoLite2-ASN.mmdb")

            if city_path.exists():
                self._city_reader = geoip2.database.Reader(str(city_path))
                logger.info("geoip.city_db.loaded", path=str(city_path))

            if asn_path.exists():
                self._asn_reader = geoip2.database.Reader(str(asn_path))
                logger.info("geoip.asn_db.loaded", path=str(asn_path))

            self._initialized = self._city_reader is not None

        except ImportError:
            logger.warning("geoip.geoip2_not_installed", hint="pip install geoip2")
        except Exception as e:
            logger.warning("geoip.init_failed", error=str(e))

    @property
    def is_enabled(self) -> bool:
        """Check if GeoIP service is initialized and database is loaded."""
        return self._initialized

    def lookup(self, ip_address: str) -> GeoIPResult:
        """
        Look up geolocation for an IP address.

        Args:
            ip_address: IPv4 or IPv6 address string

        Returns:
            GeoIPResult with location data
        """
        return self._lookup_cached(ip_address)

    # Note: Using lru_cache on unbound function is fine, but on methods
    # can cause memory leaks. However, this is a singleton service with
    # bounded cache size, so it's acceptable. Adding noqa to silence.
    @lru_cache(maxsize=5000)  # noqa: B019
    def _lookup_cached(self, ip_address: str) -> GeoIPResult:
        """Cached internal lookup to avoid MaxMind processing overhead."""

        # Validate IP
        try:
            ip_obj = ipaddress.ip_address(ip_address)
        except ValueError:
            logger.warning("geoip.invalid_ip", ip=ip_address)
            return GeoIPResult(ip=ip_address)

        # Skip private/reserved IPs
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_reserved:
            return GeoIPResult(
                ip=ip_address,
                country_code="PRIVATE",
                country_name="Private Network",
                confidence=1.0,
            )

        # Use MaxMind if available
        if self._initialized:
            return self._lookup_maxmind(ip_address)

        # Fallback to ASN-based heuristics
        return self._lookup_fallback(ip_address)

    def _lookup_maxmind(self, ip_address: str) -> GeoIPResult:
        # Since dataclass is frozen, we must construct it with all values
        # or use replace() but replace() is slow. Better explicit construction.

        c_code, c_name, reg, city, lat, lon = None, None, None, None, None, None
        asn, asn_org = None, None
        vpn, hosting = False, False
        conf = 0.0

        try:
            if self._city_reader:
                city_response = self._city_reader.city(ip_address)
                c_code = city_response.country.iso_code
                c_name = city_response.country.name
                reg = (
                    city_response.subdivisions.most_specific.name
                    if city_response.subdivisions
                    else None
                )
                city = city_response.city.name
                lat = city_response.location.latitude
                lon = city_response.location.longitude
                conf = 0.9

            if self._asn_reader:
                asn_response = self._asn_reader.asn(ip_address)
                asn = asn_response.autonomous_system_number
                asn_org = asn_response.autonomous_system_organization

                # Check if ASN is known VPN/proxy
                if asn in VPN_PROXY_ASNS:
                    vpn = True
                    hosting = True

        except Exception as e:
            logger.debug("geoip.maxmind_lookup_failed", ip=ip_address, error=str(e))

        return GeoIPResult(
            ip=ip_address,
            country_code=c_code,
            country_name=c_name,
            region=reg,
            city=city,
            latitude=lat,
            longitude=lon,
            asn=asn,
            asn_org=asn_org,
            is_vpn=vpn,
            is_hosting=hosting,
            confidence=conf,
        )

    def _lookup_fallback(self, ip_address: str) -> GeoIPResult:
        """Fallback lookup using IP range heuristics (when MaxMind not available)."""
        c_code, c_name = None, None
        conf = 0.0

        # Basic heuristics based on common IP ranges
        # This is a simplified fallback - not accurate for production
        try:
            ip_obj = ipaddress.ip_address(ip_address)
            # Check if IP is in common Indonesian ranges (simplified)
            # Real implementation would use a routing table or BGP data
            first_octet = int(str(ip_obj).split(".")[0]) if "." in str(ip_obj) else 0

            # Common Indonesian IP ranges (very simplified)
            if first_octet in [114, 118, 125, 180, 182, 202, 203]:
                c_code = "ID"
                c_name = "Indonesia"
                conf = 0.5
        except Exception as e:
            logger.debug("geoip.fallback_lookup_error", ip=ip_address, error=str(e))

        return GeoIPResult(
            ip=ip_address,
            country_code=c_code,
            country_name=c_name,
            confidence=conf,
        )

    def is_indonesian_ip(self, ip_address: str) -> bool:
        """Check if IP is from Indonesia."""
        result = self.lookup(ip_address)
        return result.country_code == "ID"

    def is_vpn_or_proxy(self, ip_address: str) -> bool:
        """Check if IP is likely a VPN or proxy."""
        result = self.lookup(ip_address)
        return result.is_vpn or result.is_proxy or result.is_tor

    def get_asn(self, ip_address: str) -> int | None:
        """Get ASN for an IP address."""
        result = self.lookup(ip_address)
        return result.asn


# Singleton instance
geoip_service = GeoIPService()


# ==============================================================================
# HELPER FUNCTIONS (for policy integration)
# ==============================================================================


@lru_cache(maxsize=10000)
def get_geo_country(ip: str) -> str:
    """Get country code for policy matching (cached)."""
    result = geoip_service.lookup(ip)
    return result.country_code or "UNKNOWN"


@lru_cache(maxsize=10000)
def get_geo_asn(ip: str) -> int:
    """Get ASN for policy matching (cached)."""
    result = geoip_service.lookup(ip)
    return result.asn or 0


@lru_cache(maxsize=10000)
def is_vpn(ip: str) -> bool:
    """Check VPN status for policy matching (cached)."""
    return geoip_service.is_vpn_or_proxy(ip)


def inject_geo_context(context: dict[str, Any]) -> dict[str, Any]:
    """
    Inject GeoIP data into policy context.

    Looks for IP in:
    - Framed-IP-Address (client IP assigned by NAS)
    - NAS-IP-Address (not ideal but fallback)
    """
    # Try Framed-IP-Address first (actual client IP)
    client_ip = context.get("Framed-IP-Address") or context.get("NAS-IP-Address")

    if client_ip:
        geo_result = geoip_service.lookup(client_ip)
        context["Geo-Country"] = geo_result.country_code or "UNKNOWN"
        context["Geo-Country-Name"] = geo_result.country_name or "Unknown"
        context["Geo-Region"] = geo_result.region or ""
        context["Geo-City"] = geo_result.city or ""
        context["Geo-ASN"] = str(geo_result.asn) if geo_result.asn else ""
        context["Geo-ASN-Org"] = geo_result.asn_org or ""
        context["Geo-Is-VPN"] = str(geo_result.is_vpn).lower()
        context["Geo-Is-Hosting"] = str(geo_result.is_hosting).lower()

    return context
