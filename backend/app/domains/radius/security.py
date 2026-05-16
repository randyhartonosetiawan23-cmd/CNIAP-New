# [CRITICAL] Do NOT use '' here.
"""RADIUS Attribute Security Classification
OWASP ASVS V8.2.2: Data Classification
"""

# Use explicit typing.Dict for compatibility.

from enum import StrEnum


class AttributeSensitivity(StrEnum):
    """Security classification for RADIUS attributes.

    Determines:
    - Access control requirements
    - Encryption requirements
    - Audit logging level
    - Display masking
    """

    PUBLIC = "public"  # Can be logged/displayed freely
    INTERNAL = "internal"  # Internal use, limited logging
    CONFIDENTIAL = "confidential"  # Passwords - strict access control
    SECRET = "secret"  # Highest protection (not a password, enum value)  # nosec B105


# Comprehensive mapping of RADIUS attributes to sensitivity levels
ATTRIBUTE_SENSITIVITY_MAP: dict[str, AttributeSensitivity] = {
    # Authentication Credentials (CONFIDENTIAL)
    "Cleartext-Password": AttributeSensitivity.CONFIDENTIAL,
    "User-Password": AttributeSensitivity.CONFIDENTIAL,
    "NT-Password": AttributeSensitivity.CONFIDENTIAL,
    "LM-Password": AttributeSensitivity.CONFIDENTIAL,
    "MD5-Password": AttributeSensitivity.CONFIDENTIAL,
    "SHA-Password": AttributeSensitivity.CONFIDENTIAL,
    "SMD5-Password": AttributeSensitivity.CONFIDENTIAL,
    "SSHA-Password": AttributeSensitivity.CONFIDENTIAL,
    "Crypt-Password": AttributeSensitivity.CONFIDENTIAL,
    "CHAP-Password": AttributeSensitivity.CONFIDENTIAL,
    # NAS Shared Secrets (SECRET)
    "Shared-Secret": AttributeSensitivity.SECRET,
    "Secret": AttributeSensitivity.SECRET,
    # SNMP Community Strings (SECRET)
    "SNMP-Community": AttributeSensitivity.SECRET,
    # Access Control (INTERNAL)
    "Mikrotik-Rate-Limit": AttributeSensitivity.INTERNAL,
    # [2026-05-11] AI-ASSISTANT — added custom VSA alias (maps to same vendor attribute ID 8)
    "CNIAP-MikroTik-Rate-Limit": AttributeSensitivity.INTERNAL,
    "Mikrotik-Address-List": AttributeSensitivity.INTERNAL,
    "Cisco-AVPair": AttributeSensitivity.INTERNAL,
    "Filter-ID": AttributeSensitivity.INTERNAL,
    "Tunnel-Type": AttributeSensitivity.INTERNAL,
    "Tunnel-Medium-Type": AttributeSensitivity.INTERNAL,
    "Tunnel-Private-Group-ID": AttributeSensitivity.INTERNAL,
    "Egress-VLAN-ID": AttributeSensitivity.INTERNAL,
    "Ingress-Filters": AttributeSensitivity.INTERNAL,
    # Session Control (PUBLIC)
    "Session-Timeout": AttributeSensitivity.PUBLIC,
    "Idle-Timeout": AttributeSensitivity.PUBLIC,
    "Termination-Action": AttributeSensitivity.PUBLIC,
    "Called-Station-ID": AttributeSensitivity.PUBLIC,
    "Calling-Station-ID": AttributeSensitivity.PUBLIC,
    "NAS-Identifier": AttributeSensitivity.PUBLIC,
    "NAS-IP-Address": AttributeSensitivity.PUBLIC,
    "Service-Type": AttributeSensitivity.PUBLIC,
    "Framed-Protocol": AttributeSensitivity.PUBLIC,
    "Framed-IP-Address": AttributeSensitivity.PUBLIC,
    "Framed-IP-Netmask": AttributeSensitivity.PUBLIC,
    "Reply-Message": AttributeSensitivity.PUBLIC,
}


def get_attribute_sensitivity(attribute: str) -> AttributeSensitivity:
    """Get security classification for a RADIUS attribute.

    Args:
        attribute: RADIUS attribute name

    Returns:
        AttributeSensitivity enum value

    OWASP ASVS V8.2.2: Appropriate data classification

    """
    return ATTRIBUTE_SENSITIVITY_MAP.get(
        attribute,
        AttributeSensitivity.INTERNAL,  # Default: internal if unknown
    )


def requires_encryption(attribute: str) -> bool:
    """Check if attribute value should be encrypted at rest.

    Args:
        attribute: RADIUS attribute name

    Returns:
        True if encryption required

    OWASP ASVS V2.4.1: Credentials protected at rest
    OWASP ASVS V6.2.1: Use approved cryptographic algorithms

    """
    sensitivity = get_attribute_sensitivity(attribute)
    return sensitivity in {
        AttributeSensitivity.CONFIDENTIAL,
        AttributeSensitivity.SECRET,
    }


def requires_approval(attribute: str) -> bool:
    """Check if attribute changes require approval workflow.

    Args:
        attribute: RADIUS attribute name

    Returns:
        True if approval required

    OWASP ASVS V4.1.2: Access control with approval for sensitive operations

    """
    sensitivity = get_attribute_sensitivity(attribute)
    return sensitivity == AttributeSensitivity.SECRET


def should_mask_in_logs(attribute: str) -> bool:
    """Check if attribute value should be masked in logs.

    Args:
        attribute: RADIUS attribute name

    Returns:
        True if masking required

    OWASP ASVS V7.1.3: Sensitive data not included in logs

    """
    sensitivity = get_attribute_sensitivity(attribute)
    return sensitivity in {
        AttributeSensitivity.CONFIDENTIAL,
        AttributeSensitivity.SECRET,
    }


def get_required_permission(attribute: str) -> str:
    """Get minimum permission required to view/modify attribute.

    Args:
        attribute: RADIUS attribute name

    Returns:
        Permission string (from auth_types.Permission)

    OWASP ASVS V4.1.1: Access control enforcement

    """
    sensitivity = get_attribute_sensitivity(attribute)

    if sensitivity == AttributeSensitivity.SECRET:
        return "radius:secret_view"
    if sensitivity == AttributeSensitivity.CONFIDENTIAL:
        return "radius:confidential_view"
    if sensitivity == AttributeSensitivity.INTERNAL:
        return "radius:write"
    # PUBLIC
    return "radius:read"


def mask_value_for_logging(attribute: str, value: str) -> str:
    """Mask sensitive values for safe logging.

    Args:
        attribute: RADIUS attribute name
        value: Attribute value

    Returns:
        Masked value or original if not sensitive

    Example:
        mask_value_for_logging("Cleartext-Password", "secret123")
        # Returns: "******"

    """
    if should_mask_in_logs(attribute):
        return "******"
    return value


# Helper for bulk classification
def classify_attributes(attributes: dict[str, str]) -> dict[str, str]:
    """Classify multiple attributes at once.

    Args:
        attributes: Dictionary of {attribute_name: value}

    Returns:
        Dictionary of {attribute_name: sensitivity_level}

    """
    return {attr: get_attribute_sensitivity(attr).value for attr in attributes}
