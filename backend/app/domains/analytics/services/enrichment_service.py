"""
Analytics Enrichment Service.

Responsibilities:
- Resolve IP Addresses to Hostnames (Reverse DNS)
- Map IPs to ASNs/Organizations (GeoIP)
- Cache results to minimize DNS latency
"""

from __future__ import annotations

import asyncio

import dns.asyncresolver
import dns.resolver
import dns.reversename
from structlog import get_logger

from app.core.cache import cache

logger = get_logger("app.services.enrichment")

# Cache TTL for DNS results (e.g. 1 hour)
DNS_CACHE_TTL = 3600
# Suffixes to strip for cleaner display (optional)
STRIP_SUFFIXES = [
    ".1e100.net",
    ".deploy.akamaitechnologies.com",
    ".bc.googleusercontent.com",
]


class EnrichmentService:
    """
    [PERF] Service for enriching IP data with Metadata (DNS/ASN).
    Uses caching and async resolution to avoid blocking.
    """

    def __init__(self) -> None:
        self.resolver = dns.asyncresolver.Resolver()
        self.resolver.timeout = 2.0
        self.resolver.lifetime = 2.0

    async def _resolve_single_ip(self, ip: str) -> str | None:
        """Resolve a single IP to hostname."""
        # 1. Check Redis Cache first
        cache_key = f"enrich:dns:{ip}"
        cached_name = await cache.get(cache_key)
        if cached_name:
            if cached_name == "__NX__":  # Negative cache
                return None
            return str(cached_name)

        # 2. Perform DNS Lookup
        try:
            # Construct reverse name (e.g., 4.4.8.8.in-addr.arpa)
            rev_name = dns.reversename.from_address(ip)
            answer = await self.resolver.resolve(rev_name, "PTR")

            if answer:
                hostname = str(answer[0]).rstrip(".")

                # [OPTIONAL] Clean up hostname
                # e.g., "fra16s52-in-f14.1e100.net" -> "google.com" logic could happen here
                # For now, return full hostname as requested

                await cache.set(cache_key, hostname, ttl=DNS_CACHE_TTL)
                return hostname

        except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
            # Cache negative result to avoid retry storm
            await cache.set(cache_key, "__NX__", ttl=600)  # 10 min negative cache
        except Exception as e:
            logger.debug("dns.resolve_failed", ip=ip, error=str(e))

        return None

    async def batch_resolve_hostnames(self, ips: list[str]) -> dict[str, str]:
        """
        Resolve multiple IPs concurrently.
        Returns: Dict[ip, hostname]
        """
        unique_ips = list(set(ips))
        tasks = [self._resolve_single_ip(ip) for ip in unique_ips]

        results = await asyncio.gather(*tasks, return_exceptions=True)

        mapping = {}
        for ip, result in zip(unique_ips, results, strict=False):
            if isinstance(result, str) and result:
                mapping[ip] = result
            # Ignore failures/None

        return mapping

    def simplify_hostname(self, hostname: str) -> str:
        """Helper to make hostname human-readable."""
        # Generic cleaner
        return hostname


# Singleton
enrichment_service = EnrichmentService()
