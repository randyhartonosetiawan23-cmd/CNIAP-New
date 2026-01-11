"""
Aruba (HPE) Role-Based ACL Template.

Generates role-based ACL commands compatible with:
- Aruba Mobility Controllers
- Aruba Instant APs
- Aruba CX Switches

Syntax Reference:
    ip access-list session <name>
    user <role> <protocol> <dst> <port> <action>
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from app.domains.policy.services.vendor_templates.base import ACLTemplateBase

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule


class ArubaTemplate(ACLTemplateBase):
    """ACL template for Aruba (HPE) network devices."""

    VENDOR_NAME = "aruba"
    MAX_ACL_NAME_LENGTH = 64

    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate Aruba session ACL commands.

        Example output:
            ip access-list session CNIAP_1_block_iot
            user network any tcp 443 deny
            !
            user-role CNIAP_1_block_iot
            session-acl CNIAP_1_block_iot
            !
        """
        commands = []
        acl_name = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        # Determine action
        action = "deny" if policy.effect.value == "deny" else "permit"

        # Build ACL entry
        protocol = conditions.get("protocol", "any")
        dst_ip = conditions.get("dst_ip", "any")
        dst_port = conditions.get("dst_port")

        # Normalize destination
        if dst_ip and "/" not in dst_ip:
            dst_part = f"host {dst_ip}"
        elif dst_ip:
            dst_part = f"network {dst_ip}"
        else:
            dst_part = "any"

        # Build port part
        port_part = str(dst_port) if dst_port else "any"

        # Session ACL
        commands.append(f"ip access-list session {acl_name}")
        commands.append(f"  user {dst_part} {protocol} {port_part} {action}")
        commands.append("!")

        # Create user-role with this ACL
        commands.append(f"user-role {acl_name}")
        commands.append(f"  session-acl {acl_name}")
        commands.append("!")

        commands.append("write memory")

        self.log_generation(policy.id, len(commands))
        return commands

    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """
        Generate commands to remove an Aruba ACL and role.

        Example output:
            no user-role CNIAP_1_block_iot
            no ip access-list session CNIAP_1_block_iot
            write memory
        """
        if acl_name is None:
            acl_name = f"CNIAP_{policy_id}"

        return [
            f"no user-role {acl_name}",
            f"no ip access-list session {acl_name}",
            "write memory",
        ]

    def generate_arubaos_cx_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate ArubaOS-CX ACL commands for CX switches.

        Syntax is different from Mobility Controllers.

        Example output:
            access-list ip CNIAP_1
            10 deny tcp any 10.0.0.1/32 eq 443
            exit
        """
        commands = []
        acl_name = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        action = "deny" if policy.effect.value == "deny" else "permit"
        protocol = conditions.get("protocol", "ip")

        src_ip = conditions.get("src_ip", "any")
        dst_ip = conditions.get("dst_ip", "any")
        dst_port = conditions.get("dst_port")

        # Normalize IPs
        src_part = src_ip if src_ip != "any" else "any"
        dst_part = dst_ip if dst_ip != "any" else "any"

        # Build ACL line
        seq = 10  # Sequence number
        acl_line = f"{seq} {action} {protocol} {src_part} {dst_part}"

        if dst_port and protocol in ("tcp", "udp"):
            acl_line += f" eq {dst_port}"

        commands.append(f"access-list ip {acl_name}")
        commands.append(acl_line)
        commands.append("exit")
        commands.append("write memory")

        return commands
