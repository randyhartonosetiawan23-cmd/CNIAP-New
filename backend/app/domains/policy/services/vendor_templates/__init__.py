"""
Vendor ACL Templates for Policy Engine.

This package contains vendor-specific command generators for translating
PolicyRule objects into device-specific ACL/firewall commands.

Supported Vendors:
- Cisco IOS/IOS-XE: Extended ACLs
- MikroTik RouterOS: /ip firewall filter
- Ubiquiti UniFi/EdgeRouter: iptables
- Ruijie: Cisco-compatible ACLs
- Aruba: Role-based ACLs
- Juniper JUNOS: firewall filter

Security:
- All templates use parameterized command generation
- No direct string formatting with user input
- Input validation on all condition values

OWASP ASVS V5.3: Command Injection Prevention
"""

from app.domains.policy.services.vendor_templates.aruba import ArubaTemplate
from app.domains.policy.services.vendor_templates.base import (
    ACLTemplateBase,
    VendorType,
)
from app.domains.policy.services.vendor_templates.cisco_ios import CiscoIOSTemplate
from app.domains.policy.services.vendor_templates.juniper import JuniperTemplate
from app.domains.policy.services.vendor_templates.mikrotik import MikroTikTemplate
from app.domains.policy.services.vendor_templates.ruijie import RuijieTemplate
from app.domains.policy.services.vendor_templates.ubiquiti import UbiquitiTemplate

# Template registry
VENDOR_TEMPLATES: dict[VendorType, type[ACLTemplateBase]] = {
    VendorType.CISCO_IOS: CiscoIOSTemplate,
    VendorType.CISCO_IOSXE: CiscoIOSTemplate,
    VendorType.MIKROTIK: MikroTikTemplate,
    VendorType.UBIQUITI: UbiquitiTemplate,
    VendorType.UNIFI: UbiquitiTemplate,
    VendorType.RUIJIE: RuijieTemplate,
    VendorType.ARUBA: ArubaTemplate,
    VendorType.JUNIPER: JuniperTemplate,
}


def get_template(vendor: str | VendorType) -> ACLTemplateBase:
    """
    Get the appropriate ACL template for a vendor.

    Args:
        vendor: Vendor name or VendorType enum

    Returns:
        Instantiated template for the vendor

    Raises:
        ValueError: If vendor is not supported
    """
    if isinstance(vendor, str):
        try:
            vendor_type = VendorType(vendor.lower())
        except ValueError:
            # Try common aliases
            aliases = {
                "cisco": VendorType.CISCO_IOS,
                "ios": VendorType.CISCO_IOS,
                "ios-xe": VendorType.CISCO_IOSXE,
                "routeros": VendorType.MIKROTIK,
                "edgerouter": VendorType.UBIQUITI,
                "unifi-switch": VendorType.UNIFI,
                "junos": VendorType.JUNIPER,
            }
            vendor_type = aliases.get(vendor.lower())
            if vendor_type is None:
                msg = f"Unsupported vendor: {vendor}"
                raise ValueError(msg) from None
    else:
        vendor_type = vendor

    template_class = VENDOR_TEMPLATES.get(vendor_type)
    if template_class is None:
        msg = f"No template for vendor: {vendor_type}"
        raise ValueError(msg)

    return template_class()


__all__ = [
    "ACLTemplateBase",
    "ArubaTemplate",
    "CiscoIOSTemplate",
    "JuniperTemplate",
    "MikroTikTemplate",
    "RuijieTemplate",
    "UbiquitiTemplate",
    "VendorType",
    "get_template",
]
