"""
Juniper JUNOS Firewall Template.

Generates firewall filter commands compatible with:
- Juniper EX Series (switches)
- Juniper MX Series (routers)
- Juniper SRX Series (security appliances)

Syntax Reference:
    set firewall family inet filter <name> term <term> from source-address <ip>
    set firewall family inet filter <name> term <term> then <action>
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from app.domains.policy.services.vendor_templates.base import ACLTemplateBase

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule


class JuniperTemplate(ACLTemplateBase):
    """ACL template for Juniper JUNOS devices."""

    VENDOR_NAME = "juniper"
    MAX_ACL_NAME_LENGTH = 64

    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate Juniper JUNOS firewall filter commands.

        Example output:
            configure
            set firewall family inet filter CNIAP_1_block_iot term rule1 from source-address 10.0.0.0/24
            set firewall family inet filter CNIAP_1_block_iot term rule1 from protocol tcp
            set firewall family inet filter CNIAP_1_block_iot term rule1 from destination-port 443
            set firewall family inet filter CNIAP_1_block_iot term rule1 then discard
            commit
        """
        commands = []
        filter_name = self.sanitize_acl_name(policy.name, policy.id)
        term_name = "rule1"
        conditions = self.extract_conditions(policy)

        # Determine action
        action = "discard" if policy.effect.value == "deny" else "accept"

        # Enter configure mode
        commands.append("configure")

        # Add description
        commands.append(
            f"set firewall family inet filter {filter_name} term {term_name} "
            f"/* CNIAP Policy {policy.id}: {policy.name} */"
        )

        # Add conditions
        if conditions.get("src_ip"):
            commands.append(
                f"set firewall family inet filter {filter_name} term {term_name} "
                f"from source-address {conditions['src_ip']}"
            )

        if conditions.get("dst_ip"):
            commands.append(
                f"set firewall family inet filter {filter_name} term {term_name} "
                f"from destination-address {conditions['dst_ip']}"
            )

        if conditions.get("protocol") and conditions["protocol"] != "ip":
            commands.append(
                f"set firewall family inet filter {filter_name} term {term_name} "
                f"from protocol {conditions['protocol']}"
            )

        if conditions.get("dst_port"):
            commands.append(
                f"set firewall family inet filter {filter_name} term {term_name} "
                f"from destination-port {conditions['dst_port']}"
            )

        if conditions.get("src_port"):
            commands.append(
                f"set firewall family inet filter {filter_name} term {term_name} "
                f"from source-port {conditions['src_port']}"
            )

        # Add action
        commands.append(
            f"set firewall family inet filter {filter_name} term {term_name} then {action}"
        )

        # Add logging if action is discard
        if action == "discard":
            commands.append(
                f"set firewall family inet filter {filter_name} term {term_name} then log"
            )

        # Commit changes
        commands.append("commit")

        self.log_generation(policy.id, len(commands))
        return commands

    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """
        Generate commands to remove a Juniper firewall filter.

        Example output:
            configure
            delete firewall family inet filter CNIAP_1_block_iot
            commit
        """
        if acl_name is None:
            acl_name = f"CNIAP_{policy_id}"

        return [
            "configure",
            f"delete firewall family inet filter {acl_name}",
            "commit",
        ]

    def apply_to_interface(
        self,
        filter_name: str,
        interface: str,
        direction: str = "input",
    ) -> list[str]:
        """
        Generate commands to apply filter to an interface.

        Args:
            filter_name: Name of the firewall filter
            interface: Interface name (e.g., "ge-0/0/0")
            direction: "input" or "output"

        Returns:
            List of JUNOS set commands
        """
        unit = "0"  # Default unit
        if "." in interface:
            interface, unit = interface.split(".", 1)

        return [
            "configure",
            f"set interfaces {interface} unit {unit} family inet filter {direction} {filter_name}",
            "commit",
        ]

    def generate_srx_security_policy(self, policy: PolicyRule) -> list[str]:
        """
        Generate SRX-specific security policy commands.

        For Juniper SRX firewalls (zone-based).

        Example output:
            configure
            set security policies from-zone trust to-zone untrust policy CNIAP_1 match ...
            set security policies from-zone trust to-zone untrust policy CNIAP_1 then deny
            commit
        """
        commands = []
        policy_name = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        action = "deny" if policy.effect.value == "deny" else "permit"

        # Default zones
        from_zone = "trust"
        to_zone = "untrust"

        commands.append("configure")

        # Match conditions
        match_parts = []
        if conditions.get("src_ip"):
            match_parts.append(f"source-address {conditions['src_ip']}")
        else:
            match_parts.append("source-address any")

        if conditions.get("dst_ip"):
            match_parts.append(f"destination-address {conditions['dst_ip']}")
        else:
            match_parts.append("destination-address any")

        match_parts.append("application any")

        base = f"set security policies from-zone {from_zone} to-zone {to_zone} policy {policy_name}"

        for part in match_parts:
            commands.append(f"{base} match {part}")

        commands.append(f"{base} then {action}")
        commands.append(f"{base} then log session-init")

        commands.append("commit")

        return commands
