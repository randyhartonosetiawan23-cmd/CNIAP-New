"""
Cisco IOS/IOS-XE ACL Template.

Generates Extended ACL commands compatible with:
- Cisco IOS (Catalyst series)
- Cisco IOS-XE (modern platforms)
- Cisco Nexus (with minor syntax differences)

Syntax Reference:
    ip access-list extended <name>
    permit|deny <protocol> <src> <dst> [eq <port>]
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from app.domains.policy.services.vendor_templates.base import ACLTemplateBase

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule


class CiscoIOSTemplate(ACLTemplateBase):
    """ACL template for Cisco IOS/IOS-XE devices."""

    VENDOR_NAME = "cisco_ios"
    MAX_ACL_NAME_LENGTH = 64

    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate Cisco IOS Extended ACL commands.

        Example output:
            configure terminal
            ip access-list extended CNIAP_1_block_iot
            permit tcp any host 10.0.0.1 eq 443
            exit
            end
            write memory
        """
        commands = []
        acl_name = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        # Determine action
        action = "deny" if policy.effect.value == "deny" else "permit"

        # Build ACL entry
        protocol = conditions.get("protocol", "ip")
        src_ip = conditions.get("src_ip")
        dst_ip = conditions.get("dst_ip")
        dst_port = conditions.get("dst_port")

        # Build source part
        if src_ip:
            if "/" in src_ip:
                ip, wildcard = self.ip_to_wildcard(src_ip)
                src_part = f"{ip} {wildcard}"
            else:
                src_part = f"host {src_ip}"
        else:
            src_part = "any"

        # Build destination part
        if dst_ip:
            if "/" in dst_ip:
                ip, wildcard = self.ip_to_wildcard(dst_ip)
                dst_part = f"{ip} {wildcard}"
            else:
                dst_part = f"host {dst_ip}"
        else:
            dst_part = "any"

        # Build port part (only for TCP/UDP)
        port_part = ""
        if dst_port and protocol in ("tcp", "udp"):
            port_part = f" eq {dst_port}"

        # Construct ACL line
        acl_line = f"{action} {protocol} {src_part} {dst_part}{port_part}"

        # Generate full command sequence
        commands = [
            "configure terminal",
            f"ip access-list extended {acl_name}",
            f"remark CNIAP Policy ID {policy.id}: {policy.name}",
            acl_line,
            "exit",
            "end",
            "write memory",
        ]

        self.log_generation(policy.id, len(commands))
        return commands

    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """
        Generate commands to remove a Cisco ACL.

        Example output:
            configure terminal
            no ip access-list extended CNIAP_1_block_iot
            end
            write memory
        """
        if acl_name is None:
            acl_name = f"CNIAP_{policy_id}_*"  # Wildcard pattern for search

        return [
            "configure terminal",
            f"no ip access-list extended {acl_name}",
            "end",
            "write memory",
        ]

    def apply_to_interface(
        self,
        acl_name: str,
        interface: str,
        direction: str = "in",
    ) -> list[str]:
        """
        Generate commands to apply ACL to an interface.

        Args:
            acl_name: Name of the ACL
            interface: Interface name (e.g., "GigabitEthernet0/1")
            direction: "in" or "out"

        Returns:
            List of commands
        """
        return [
            "configure terminal",
            f"interface {interface}",
            f"ip access-group {acl_name} {direction}",
            "exit",
            "end",
            "write memory",
        ]
