"""
Base ACL Template Interface.

All vendor-specific templates must inherit from ACLTemplateBase.

Security:
- OWASP ASVS V5.1: Input validation
- OWASP ASVS V5.3: Command injection prevention
"""

from __future__ import annotations

import ipaddress
import re
from abc import ABC, abstractmethod
from enum import Enum
from typing import TYPE_CHECKING, Any

from structlog import get_logger

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule

logger = get_logger("policy.vendor_template")


class VendorType(str, Enum):
    """Supported network device vendors."""

    CISCO_IOS = "cisco_ios"
    CISCO_IOSXE = "cisco_iosxe"
    MIKROTIK = "mikrotik"
    UBIQUITI = "ubiquiti"
    UNIFI = "unifi"
    RUIJIE = "ruijie"
    ARUBA = "aruba"
    JUNIPER = "juniper"
    HPE = "hpe"
    GENERIC = "generic"


class ACLTemplateBase(ABC):
    """
    Abstract base class for vendor-specific ACL generation.

    All implementations must override:
    - generate_acl(): Create CLI commands for a policy
    - generate_remove_acl(): Create commands to remove a policy
    - validate_condition(): Vendor-specific validation
    """

    # Vendor name for logging
    VENDOR_NAME: str = "generic"

    # Maximum ACL name length
    MAX_ACL_NAME_LENGTH: int = 64

    # Allowed characters in ACL names (alphanumeric + underscore)
    ACL_NAME_PATTERN: re.Pattern = re.compile(r"^[a-zA-Z0-9_-]+$")

    @abstractmethod
    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate list of CLI commands for this policy.

        Args:
            policy: PolicyRule object with conditions and actions

        Returns:
            List of CLI commands to execute in order
        """
        pass

    @abstractmethod
    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """
        Generate commands to remove a policy.

        Args:
            policy_id: ID of the policy to remove
            acl_name: Optional ACL name if known

        Returns:
            List of CLI commands to remove the ACL
        """
        pass

    def sanitize_acl_name(self, name: str, policy_id: int) -> str:
        """
        Create a safe ACL name from policy name.

        Security: Prevents command injection via ACL names.

        Args:
            name: Original policy name
            policy_id: Policy ID for uniqueness

        Returns:
            Safe ACL name
        """
        # Remove non-alphanumeric characters
        safe_name = re.sub(r"[^a-zA-Z0-9_]", "_", name)

        # Prefix with CNIAP for identification
        acl_name = f"CNIAP_{policy_id}_{safe_name}"

        # Truncate if too long
        if len(acl_name) > self.MAX_ACL_NAME_LENGTH:
            acl_name = acl_name[: self.MAX_ACL_NAME_LENGTH]

        return acl_name

    def validate_ip(self, ip_str: str) -> bool:
        """
        Validate IP address or CIDR notation.

        Args:
            ip_str: IP address or CIDR string

        Returns:
            True if valid
        """
        try:
            if "/" in ip_str:
                ipaddress.ip_network(ip_str, strict=False)
            else:
                ipaddress.ip_address(ip_str)
            return True
        except ValueError:
            return False

    def validate_port(self, port: int | str) -> bool:
        """
        Validate port number.

        Args:
            port: Port number

        Returns:
            True if valid (1-65535)
        """
        try:
            port_int = int(port)
            return 1 <= port_int <= 65535
        except (ValueError, TypeError):
            return False

    def validate_protocol(self, protocol: str) -> str | None:
        """
        Validate and normalize protocol name.

        Args:
            protocol: Protocol name or number

        Returns:
            Normalized protocol name or None if invalid
        """
        protocol_map = {
            "tcp": "tcp",
            "6": "tcp",
            "udp": "udp",
            "17": "udp",
            "icmp": "icmp",
            "1": "icmp",
            "ip": "ip",
            "any": "ip",
        }
        return protocol_map.get(str(protocol).lower())

    def extract_conditions(self, policy: PolicyRule) -> dict[str, Any]:
        """
        Extract and validate conditions from policy.

        Returns:
            Dict with validated condition values
        """
        conditions = policy.conditions
        result = {
            "src_ip": None,
            "dst_ip": None,
            "src_port": None,
            "dst_port": None,
            "protocol": "ip",
        }

        # Recursively extract from nested structure
        rules = conditions.get("rules", [])
        for rule in rules:
            field = rule.get("field", "").lower()
            value = rule.get("value", "")

            if field == "src_ip" and self.validate_ip(value):
                result["src_ip"] = value
            elif field == "dst_ip" and self.validate_ip(value):
                result["dst_ip"] = value
            elif field == "src_port" and self.validate_port(value):
                result["src_port"] = int(value)
            elif field == "dst_port" and self.validate_port(value):
                result["dst_port"] = int(value)
            elif field == "protocol":
                proto = self.validate_protocol(value)
                if proto:
                    result["protocol"] = proto

        return result

    def ip_to_wildcard(self, cidr: str) -> tuple[str, str]:
        """
        Convert CIDR notation to IP and wildcard mask (Cisco style).

        Args:
            cidr: CIDR notation (e.g., "192.168.0.0/24")

        Returns:
            Tuple of (network_address, wildcard_mask)
        """
        try:
            network = ipaddress.ip_network(cidr, strict=False)
            hostmask = network.hostmask
            return str(network.network_address), str(hostmask)
        except ValueError:
            # Single IP - use 0.0.0.0 wildcard (network mask, not binding)
            return cidr, "0.0.0.0"  # nosec B104

    def log_generation(self, policy_id: int, command_count: int) -> None:
        """Log ACL generation for audit."""
        logger.info(
            "policy.acl.generated",
            vendor=self.VENDOR_NAME,
            policy_id=policy_id,
            command_count=command_count,
        )
