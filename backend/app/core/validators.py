"""
Core Validators Module
======================
Consolidated validation for MAC addresses, IP addresses, and network data.

This module eliminates redundant validation logic scattered across the codebase,
providing a single source of truth for network data validation.

Usage:
    from app.core.validators import normalize_mac, validate_ipv4, is_valid_cidr
"""

from __future__ import annotations

import ipaddress
import re
from typing import Any

# =============================================================================
# MAC ADDRESS UTILITIES
# =============================================================================

# Regex for various MAC formats: xx:xx:xx:xx:xx:xx, xx-xx-xx-xx-xx-xx, xxxxxxxxxxxx
MAC_PATTERN = re.compile(r"^([0-9A-Fa-f]{2}[:\-]?){5}[0-9A-Fa-f]{2}$|^[0-9A-Fa-f]{12}$")


def normalize_mac(mac: str | None) -> str | None:
    """
    Normalize MAC address to uppercase colon-separated format (XX:XX:XX:XX:XX:XX).

    Handles various input formats:
    - aa:bb:cc:dd:ee:ff -> AA:BB:CC:DD:EE:FF
    - aa-bb-cc-dd-ee-ff -> AA:BB:CC:DD:EE:FF
    - aabbccddeeff -> AA:BB:CC:DD:EE:FF
    - aabb.ccdd.eeff -> AA:BB:CC:DD:EE:FF

    Args:
        mac: MAC address in any common format

    Returns:
        Normalized MAC address or None if invalid
    """
    if not mac:
        return None

    # Remove all separators and whitespace
    clean = mac.strip().upper().replace(":", "").replace("-", "").replace(".", "")

    # Validate length
    if len(clean) != 12:
        return None

    # Validate characters
    if not all(c in "0123456789ABCDEF" for c in clean):
        return None

    # Format as colon-separated
    return ":".join(clean[i : i + 2] for i in range(0, 12, 2))


def is_valid_mac(mac: str | None) -> bool:
    """
    Check if a MAC address is valid.

    Args:
        mac: MAC address string to validate

    Returns:
        True if valid MAC address, False otherwise
    """
    return normalize_mac(mac) is not None


def mac_to_vendor_prefix(mac: str) -> str | None:
    """
    Extract OUI (Organizationally Unique Identifier) from MAC address.

    Args:
        mac: MAC address

    Returns:
        First 6 hex characters (OUI) or None if invalid
    """
    normalized = normalize_mac(mac)
    if not normalized:
        return None
    return normalized[:8]  # XX:XX:XX


# =============================================================================
# IP ADDRESS UTILITIES
# =============================================================================


def validate_ipv4(ip: str | None) -> bool:
    """
    Validate IPv4 address.

    Args:
        ip: IP address string

    Returns:
        True if valid IPv4, False otherwise
    """
    if not ip:
        return False
    try:
        addr = ipaddress.ip_address(ip)
        return isinstance(addr, ipaddress.IPv4Address)
    except ValueError:
        return False


def validate_ipv6(ip: str | None) -> bool:
    """
    Validate IPv6 address.

    Args:
        ip: IP address string

    Returns:
        True if valid IPv6, False otherwise
    """
    if not ip:
        return False
    try:
        addr = ipaddress.ip_address(ip)
        return isinstance(addr, ipaddress.IPv6Address)
    except ValueError:
        return False


def validate_ip(ip: str | None) -> bool:
    """
    Validate IP address (IPv4 or IPv6).

    Args:
        ip: IP address string

    Returns:
        True if valid IP (v4 or v6), False otherwise
    """
    if not ip:
        return False
    try:
        ipaddress.ip_address(ip)
        return True
    except ValueError:
        return False


def is_valid_cidr(cidr: str | None) -> bool:
    """
    Validate CIDR notation (e.g., 192.168.1.0/24).

    Args:
        cidr: Network in CIDR notation

    Returns:
        True if valid CIDR, False otherwise
    """
    if not cidr:
        return False
    try:
        ipaddress.ip_network(cidr, strict=False)
        return True
    except ValueError:
        return False


def ip_in_network(ip: str, network: str) -> bool:
    """
    Check if an IP address is within a network range.

    Args:
        ip: IP address to check
        network: Network in CIDR notation

    Returns:
        True if IP is in network, False otherwise
    """
    try:
        addr = ipaddress.ip_address(ip)
        net = ipaddress.ip_network(network, strict=False)
        return addr in net
    except ValueError:
        return False


def is_private_ip(ip: str) -> bool:
    """
    Check if IP address is in private range (RFC 1918 / RFC 4193).

    Args:
        ip: IP address string

    Returns:
        True if private IP, False otherwise
    """
    try:
        addr = ipaddress.ip_address(ip)
        return addr.is_private
    except ValueError:
        return False


def is_loopback_ip(ip: str) -> bool:
    """
    Check if IP address is loopback.

    Args:
        ip: IP address string

    Returns:
        True if loopback, False otherwise
    """
    try:
        addr = ipaddress.ip_address(ip)
        return addr.is_loopback
    except ValueError:
        return False


def get_network_info(cidr: str) -> dict[str, Any] | None:
    """
    Get detailed information about a network.

    Args:
        cidr: Network in CIDR notation

    Returns:
        Dictionary with network details or None if invalid
    """
    try:
        net = ipaddress.ip_network(cidr, strict=False)
        return {
            "network": str(net.network_address),
            "broadcast": (
                str(net.broadcast_address)
                if hasattr(net, "broadcast_address")
                else None
            ),
            "netmask": str(net.netmask),
            "prefix_length": net.prefixlen,
            "num_hosts": (
                net.num_addresses - 2 if net.num_addresses > 2 else net.num_addresses
            ),
            "is_private": net.is_private,
            "version": net.version,
        }
    except ValueError:
        return None


# =============================================================================
# PORT VALIDATION
# =============================================================================


def validate_port(port: int | str | None) -> bool:
    """
    Validate TCP/UDP port number (1-65535).

    Args:
        port: Port number

    Returns:
        True if valid port, False otherwise
    """
    if port is None:
        return False
    try:
        p = int(port)
        return 1 <= p <= 65535
    except (ValueError, TypeError):
        return False


def validate_port_range(port_range: str) -> bool:
    """
    Validate port range (e.g., "80-443").

    Args:
        port_range: Port range string

    Returns:
        True if valid range, False otherwise
    """
    if not port_range or "-" not in port_range:
        return validate_port(port_range)

    try:
        start, end = port_range.split("-", 1)
        start_port = int(start.strip())
        end_port = int(end.strip())
        return (
            1 <= start_port <= 65535
            and 1 <= end_port <= 65535
            and start_port <= end_port
        )
    except (ValueError, TypeError):
        return False


# =============================================================================
# HOSTNAME / DOMAIN VALIDATION
# =============================================================================

HOSTNAME_PATTERN = re.compile(r"^(?!-)[A-Za-z0-9-]{1,63}(?<!-)$")

DOMAIN_PATTERN = re.compile(
    r"^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z]{2,}$",
)


def is_valid_hostname(hostname: str | None) -> bool:
    """
    Validate hostname (single label, no dots).

    Args:
        hostname: Hostname string

    Returns:
        True if valid hostname, False otherwise
    """
    if not hostname or len(hostname) > 63:
        return False
    return bool(HOSTNAME_PATTERN.match(hostname))


def is_valid_fqdn(fqdn: str | None) -> bool:
    """
    Validate fully qualified domain name.

    Args:
        fqdn: FQDN string

    Returns:
        True if valid FQDN, False otherwise
    """
    if not fqdn or len(fqdn) > 253:
        return False
    return bool(DOMAIN_PATTERN.match(fqdn))


# =============================================================================
# VLAN VALIDATION
# =============================================================================


def validate_vlan_id(vlan_id: int | str | None) -> bool:
    """
    Validate VLAN ID (1-4094).

    Args:
        vlan_id: VLAN identifier

    Returns:
        True if valid VLAN ID, False otherwise
    """
    if vlan_id is None:
        return False
    try:
        vid = int(vlan_id)
        return 1 <= vid <= 4094
    except (ValueError, TypeError):
        return False


# =============================================================================
# PYDANTIC VALIDATORS (for use in schemas)
# =============================================================================


def pydantic_mac_validator(v: str | None) -> str | None:
    """Pydantic validator for MAC address normalization."""
    if v is None:
        return None
    normalized = normalize_mac(v)
    if normalized is None:
        msg = f"Invalid MAC address format: {v}"
        raise ValueError(msg)
    return normalized


def pydantic_ip_validator(v: str | None) -> str | None:
    """Pydantic validator for IP address validation."""
    if v is None:
        return None
    if not validate_ip(v):
        msg = f"Invalid IP address: {v}"
        raise ValueError(msg)
    return v


def pydantic_cidr_validator(v: str | None) -> str | None:
    """Pydantic validator for CIDR notation validation."""
    if v is None:
        return None
    if not is_valid_cidr(v):
        msg = f"Invalid CIDR notation: {v}"
        raise ValueError(msg)
    return v
