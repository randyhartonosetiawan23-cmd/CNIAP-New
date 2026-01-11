"""
Ubiquiti UniFi/EdgeRouter Firewall Template.

Generates iptables-style firewall commands compatible with:
- UniFi Security Gateway (USG)
- UniFi Dream Machine (UDM)
- EdgeRouter series

Syntax Reference:
    iptables -A <chain> -s <src> -d <dst> -p <proto> --dport <port> -j <action>
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from app.domains.policy.services.vendor_templates.base import ACLTemplateBase

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule


class UbiquitiTemplate(ACLTemplateBase):
    """ACL template for Ubiquiti UniFi/EdgeRouter devices."""

    VENDOR_NAME = "ubiquiti"
    MAX_ACL_NAME_LENGTH = 64

    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate iptables-style firewall commands.

        Example output:
            # CNIAP Policy 1: block_iot
            iptables -A FORWARD -s 10.0.0.0/24 -p tcp --dport 443 -j DROP
        """
        commands = []
        comment = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        # Determine action
        action = "DROP" if policy.effect.value == "deny" else "ACCEPT"

        # Build iptables command
        parts = ["iptables", "-A", "FORWARD"]

        # Add comment
        parts.extend(["-m", "comment", "--comment", f'"{comment}"'])

        # Add conditions
        if conditions.get("src_ip"):
            parts.extend(["-s", conditions["src_ip"]])

        if conditions.get("dst_ip"):
            parts.extend(["-d", conditions["dst_ip"]])

        if conditions.get("protocol") and conditions["protocol"] != "ip":
            parts.extend(["-p", conditions["protocol"]])

            # Add port if TCP/UDP
            if conditions.get("dst_port"):
                parts.extend(["--dport", str(conditions["dst_port"])])

            if conditions.get("src_port"):
                parts.extend(["--sport", str(conditions["src_port"])])

        # Add action
        parts.extend(["-j", action])

        # Add comment header
        commands.append(f"# CNIAP Policy {policy.id}: {policy.name}")
        commands.append(" ".join(parts))

        self.log_generation(policy.id, len(commands))
        return commands

    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """
        Generate commands to remove iptables rules by comment.

        Example output:
            iptables -D FORWARD -m comment --comment "CNIAP_1_*" -j DROP
        """
        comment_pattern = f"CNIAP_{policy_id}_"

        return [
            f"# Remove CNIAP Policy {policy_id}",
            f'iptables-save | grep -v "{comment_pattern}" | iptables-restore',
        ]

    def generate_edgeos_commands(self, policy: PolicyRule) -> list[str]:
        """
        Generate EdgeOS CLI commands (alternative to raw iptables).

        For use with EdgeRouter via SSH.

        Example output:
            configure
            set firewall name CNIAP_1 rule 10 action drop
            set firewall name CNIAP_1 rule 10 source address 10.0.0.0/24
            commit
            save
        """
        commands = []
        acl_name = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        action = "drop" if policy.effect.value == "deny" else "accept"
        rule_num = 10  # Default rule number

        commands.append("configure")
        commands.append(f"set firewall name {acl_name} rule {rule_num} action {action}")
        commands.append(
            f"set firewall name {acl_name} rule {rule_num} description 'CNIAP Policy {policy.id}'"
        )

        if conditions.get("src_ip"):
            commands.append(
                f"set firewall name {acl_name} rule {rule_num} source address {conditions['src_ip']}"
            )

        if conditions.get("dst_ip"):
            commands.append(
                f"set firewall name {acl_name} rule {rule_num} destination address {conditions['dst_ip']}"
            )

        if conditions.get("protocol") and conditions["protocol"] != "ip":
            commands.append(
                f"set firewall name {acl_name} rule {rule_num} protocol {conditions['protocol']}"
            )

        if conditions.get("dst_port"):
            commands.append(
                f"set firewall name {acl_name} rule {rule_num} destination port {conditions['dst_port']}"
            )

        commands.append("commit")
        commands.append("save")

        return commands
