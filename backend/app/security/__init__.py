"""
Security Module - CNIAP Enterprise

Consolidated exports for all security components.

OWASP ASVS Level 2 Compliance.
Zero Trust Architecture.
"""

from app.security.jwt_enhanced import (
    SecureSessionBinding,
    TokenRotationService,
    generate_fingerprint,
    log_security_event,
    validate_fingerprint,
)
from app.security.manager import (
    TokenError,
    TokenExpiredError,
    TokenInvalidError,
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    get_radius_nt_hash,
    verify_password,
)
from app.security.owasp_audit import (
    ComplianceLevel,
    ControlResult,
    ControlStatus,
    OWASPComplianceAudit,
)
from app.security.zero_trust import (
    SecureInputMixin,
    detect_command_injection,
    detect_path_traversal,
    detect_sql_injection,
    detect_xss,
    sanitize_string,
    validate_email,
    validate_input,
    validate_ip_address,
    validate_mac_address,
    validate_username,
)

__all__ = [
    # Compliance
    "ComplianceLevel",
    "ControlResult",
    "ControlStatus",
    "OWASPComplianceAudit",
    # Zero Trust
    "SecureInputMixin",
    # JWT Enhanced
    "SecureSessionBinding",
    # Manager
    "TokenError",
    "TokenExpiredError",
    "TokenInvalidError",
    "TokenRotationService",
    "create_access_token",
    "create_refresh_token",
    "decode_token",
    "detect_command_injection",
    "detect_path_traversal",
    "detect_sql_injection",
    "detect_xss",
    "generate_fingerprint",
    "get_password_hash",
    "get_radius_nt_hash",
    "log_security_event",
    "sanitize_string",
    "validate_email",
    "validate_fingerprint",
    "validate_input",
    "validate_ip_address",
    "validate_mac_address",
    "validate_username",
    "verify_password",
]
