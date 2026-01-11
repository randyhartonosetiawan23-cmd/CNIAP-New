"""
Ruijie ACL Template.

Generates Extended ACL commands compatible with:
- Ruijie RGOS (Cisco-compatible syntax)
- Ruijie Cloud Campus switches

Syntax is largely compatible with Cisco IOS.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from app.domains.policy.services.vendor_templates.cisco_ios import CiscoIOSTemplate

if TYPE_CHECKING:
    from app.domains.policy.models.policy import PolicyRule


class RuijieTemplate(CiscoIOSTemplate):
    """
    ACL template for Ruijie network devices.

    Inherits from CiscoIOSTemplate as Ruijie RGOS uses
    Cisco-compatible CLI syntax.

    Minor differences:
    - May not support all extended ACL features
    - write memory -> copy running-config startup-config
    """

    VENDOR_NAME = "ruijie"

    def generate_acl(self, policy: PolicyRule) -> list[str]:
        """
        Generate Ruijie ACL commands.

        Uses Cisco-compatible syntax with Ruijie-specific tweaks.
        """
        # Get base Cisco commands
        commands = super().generate_acl(policy)

        # Replace 'write memory' with Ruijie equivalent if needed
        commands = [
            cmd if cmd != "write memory" else "copy running-config startup-config"
            for cmd in commands
        ]

        return commands

    def generate_remove_acl(
        self, policy_id: int, acl_name: str | None = None
    ) -> list[str]:
        """Generate commands to remove a Ruijie ACL."""
        commands = super().generate_remove_acl(policy_id, acl_name)

        # Replace write memory
        return [
            cmd if cmd != "write memory" else "copy running-config startup-config"
            for cmd in commands
        ]
