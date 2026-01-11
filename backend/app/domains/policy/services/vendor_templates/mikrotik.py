"""
MikroTik RouterOS Firewall Template.

Generates firewall filter commands compatible with:
- MikroTik RouterOS 6.x
- MikroTik RouterOS 7.x

Syntax Reference:
    /ip firewall filter add chain=forward \
        action=drop src-address=<ip> dst-address=<ip> protocol=<proto>
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from app.domains.policy.services.vendor_templates.base import ACLTemplateBase

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule


class MikroTikTemplate(ACLTemplateBase):
    """ACL template for MikroTik RouterOS devices."""

    VENDOR_NAME = "mikrotik"
    MAX_ACL_NAME_LENGTH = 64

    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate MikroTik firewall filter commands.

        Example output:
            /ip firewall filter add chain=forward \
                comment="CNIAP_1_block_iot" action=drop \
                src-address=10.0.0.0/24 dst-port=443 protocol=tcp
        """
        commands = []
        comment = self.sanitize_acl_name(policy.name, policy.id)
        conditions = self.extract_conditions(policy)

        # Determine action
        action = "drop" if policy.effect.value == "deny" else "accept"

        # Build filter rule
        parts = [
            "/ip firewall filter add",
            "chain=forward",
            f'comment="{comment}"',
            f"action={action}",
        ]

        # Add conditions
        if conditions.get("src_ip"):
            parts.append(f"src-address={conditions['src_ip']}")

        if conditions.get("dst_ip"):
            parts.append(f"dst-address={conditions['dst_ip']}")

        if conditions.get("protocol") and conditions["protocol"] != "ip":
            parts.append(f"protocol={conditions['protocol']}")

        if conditions.get("dst_port"):
            parts.append(f"dst-port={conditions['dst_port']}")

        if conditions.get("src_port"):
            parts.append(f"src-port={conditions['src_port']}")

        # Join all parts
        commands.append(" ".join(parts))

        self.log_generation(policy.id, len(commands))
        return commands

    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """
        Generate commands to remove a MikroTik firewall rule.

        Uses comment matching for identification.

        Example output:
            /ip firewall filter remove [find comment~"CNIAP_1_"]
        """
        comment_pattern = f"CNIAP_{policy_id}_"

        return [
            f'/ip firewall filter remove [find comment~"{comment_pattern}"]',
        ]

    def generate_address_list(
        self,
        list_name: str,
        addresses: list[str],
        timeout: str | None = None,
    ) -> list[str]:
        """
        Generate commands to create/update an address list.

        Useful for dynamic blacklists/whitelists.

        Args:
            list_name: Name of the address list
            addresses: List of IP addresses or CIDRs
            timeout: Optional timeout (e.g., "1d", "1h")

        Returns:
            List of commands
        """
        commands = []

        # Remove existing list entries
        commands.append(f'/ip firewall address-list remove [find list="{list_name}"]')

        # Add new entries
        for addr in addresses:
            if self.validate_ip(addr):
                cmd = f'/ip firewall address-list add list="{list_name}" address={addr}'
                if timeout:
                    cmd += f" timeout={timeout}"
                commands.append(cmd)

        return commands

    def generate_api_commands(self, policy: PolicyRule) -> dict:
        """
        Generate MikroTik API-compatible command structure.

        For use with MikroTik REST API (RouterOS 7.1+) or
        routeros-api Python library.

        Returns:
            Dict suitable for API call
        """
        conditions = self.extract_conditions(policy)
        comment = self.sanitize_acl_name(policy.name, policy.id)
        action = "drop" if policy.effect.value == "deny" else "accept"

        api_data = {
            ".proplist": ".id",
            "chain": "forward",
            "action": action,
            "comment": comment,
        }

        if conditions.get("src_ip"):
            api_data["src-address"] = conditions["src_ip"]

        if conditions.get("dst_ip"):
            api_data["dst-address"] = conditions["dst_ip"]

        if conditions.get("protocol") and conditions["protocol"] != "ip":
            api_data["protocol"] = conditions["protocol"]

        if conditions.get("dst_port"):
            api_data["dst-port"] = str(conditions["dst_port"])

        return api_data
