"""Security Services Module - CNIAP Enterprise v2.

[SECURE SDLC] Security-focused services implementing:
- OWASP Top 10 2021 compliance
- Zero Trust Architecture principles
- Defense in Depth patterns

Services:
- XDPService: Kernel-level packet filtering via eBPF
- SpoofingService: MAC spoofing detection and alerting
"""

from app.domains.security.services.spoofing_service import (
    SpoofingAlert,
    SpoofingService,
    spoofing_service,
)
from app.domains.security.services.xdp_service import XDPService, xdp_service

__all__ = [
    "SpoofingAlert",
    "SpoofingService",
    "XDPService",
    "spoofing_service",
    "xdp_service",
]
