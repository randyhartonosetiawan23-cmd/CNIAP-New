"""
Zero Trust Input Validation Layer - CNIAP Enterprise

[OWASP A03:2021] Injection Prevention
[OWASP ASVS V5] Input Validation Requirements

Principles:
- Never trust client input
- Validate at every layer
- Sanitize before use
- Log anomalies
"""

from __future__ import annotations

import re
from ipaddress import IPv4Address, IPv6Address, ip_address
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, ConfigDict
from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Callable

logger = get_logger("security.zero_trust")


# ==============================================================================
# CONSTANTS - OWASP Recommended Patterns
# ==============================================================================

# [OWASP A03] SQL Injection patterns
SQL_INJECTION_PATTERNS = [
    r"(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|ALTER|CREATE|TRUNCATE)\b)",
    r"(--)|(;)|(/\*)|(\*/)",
    r"(\bOR\b|\bAND\b).*?=",
    r"'.*?(OR|AND).*?'",
]

# [OWASP A03] XSS patterns
XSS_PATTERNS = [
    r"<script[^>]*>",
    r"javascript:",
    r"on\w+\s*=",
    r"<iframe",
    r"<object",
    r"<embed",
    r"<svg.*?onload",
]

# [OWASP A03] Path traversal patterns
PATH_TRAVERSAL_PATTERNS = [
    r"\.\./",
    r"\.\.\\",
    r"%2e%2e/",
    r"%2e%2e\\",
]

# [OWASP A03] Command injection patterns
COMMAND_INJECTION_PATTERNS = [
    r"[;&|`$]",
    r"\$\(",
    r"\$\{",
]

# Compiled patterns for performance
_SQL_REGEX = re.compile("|".join(SQL_INJECTION_PATTERNS), re.IGNORECASE)
_XSS_REGEX = re.compile("|".join(XSS_PATTERNS), re.IGNORECASE)
_PATH_REGEX = re.compile("|".join(PATH_TRAVERSAL_PATTERNS), re.IGNORECASE)
_CMD_REGEX = re.compile("|".join(COMMAND_INJECTION_PATTERNS))


# ==============================================================================
# VALIDATION FUNCTIONS
# ==============================================================================


def sanitize_string(value: str, max_length: int = 255) -> str:
    """
    [Zero Trust] Sanitize string input.

    Args:
        value: Input string
        max_length: Maximum allowed length

    Returns:
        Sanitized string
    """
    if not isinstance(value, str):
        return ""

    # Truncate to max length
    value = value[:max_length]

    # Remove null bytes
    value = value.replace("\x00", "")

    return value.strip()


def detect_sql_injection(value: str) -> bool:
    """
    [OWASP A03] Detect potential SQL injection.

    Args:
        value: Input string to check

    Returns:
        True if potential injection detected
    """
    if not value:
        return False
    return bool(_SQL_REGEX.search(value))


def detect_xss(value: str) -> bool:
    """
    [OWASP A03] Detect potential XSS attack.

    Args:
        value: Input string to check

    Returns:
        True if potential XSS detected
    """
    if not value:
        return False
    return bool(_XSS_REGEX.search(value))


def detect_path_traversal(value: str) -> bool:
    """
    [OWASP A01] Detect potential path traversal.

    Args:
        value: Input string to check

    Returns:
        True if potential traversal detected
    """
    if not value:
        return False
    return bool(_PATH_REGEX.search(value))


def detect_command_injection(value: str) -> bool:
    """
    [OWASP A03] Detect potential command injection.

    Args:
        value: Input string to check

    Returns:
        True if potential injection detected
    """
    if not value:
        return False
    return bool(_CMD_REGEX.search(value))


def validate_input(
    value: str,
    field_name: str = "input",
    max_length: int = 255,
    allow_html: bool = False,
) -> tuple[bool, str | None]:
    """
    [Zero Trust] Comprehensive input validation.

    Args:
        value: Input to validate
        field_name: Name of field (for logging)
        max_length: Maximum allowed length
        allow_html: Whether HTML is allowed

    Returns:
        Tuple of (is_valid, error_message)
    """
    if not isinstance(value, str):
        return False, f"{field_name} must be a string"

    if len(value) > max_length:
        logger.warning(
            "zero_trust.input_too_long",
            field=field_name,
            length=len(value),
            max=max_length,
        )
        return False, f"{field_name} exceeds maximum length of {max_length}"

    if detect_sql_injection(value):
        logger.warning(
            "zero_trust.sql_injection_attempt",
            field=field_name,
            value_preview=value[:50],
        )
        return False, f"{field_name} contains invalid characters"

    if not allow_html and detect_xss(value):
        logger.warning(
            "zero_trust.xss_attempt",
            field=field_name,
            value_preview=value[:50],
        )
        return False, f"{field_name} contains invalid content"

    if detect_path_traversal(value):
        logger.warning(
            "zero_trust.path_traversal_attempt",
            field=field_name,
            value_preview=value[:50],
        )
        return False, f"{field_name} contains invalid path characters"

    if detect_command_injection(value):
        logger.warning(
            "zero_trust.command_injection_attempt",
            field=field_name,
            value_preview=value[:50],
        )
        return False, f"{field_name} contains invalid characters"

    return True, None


def validate_ip_address(value: str) -> IPv4Address | IPv6Address | None:
    """
    [Zero Trust] Validate and parse IP address.

    Args:
        value: IP address string

    Returns:
        Parsed IP address or None if invalid
    """
    try:
        return ip_address(value)
    except ValueError:
        logger.warning("zero_trust.invalid_ip", value=value)
        return None


def validate_mac_address(value: str) -> bool:
    """
    [Zero Trust] Validate MAC address format.

    Args:
        value: MAC address string

    Returns:
        True if valid MAC format
    """
    mac_pattern = re.compile(r"^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$")
    return bool(mac_pattern.match(value))


def validate_username(value: str) -> tuple[bool, str | None]:
    """
    [Zero Trust] Validate username format.

    Args:
        value: Username to validate

    Returns:
        Tuple of (is_valid, error_message)

    Rules:
    - 3-64 characters
    - Alphanumeric, underscores, hyphens, dots, @
    - Must start with alphanumeric
    """
    if not value:
        return False, "Username is required"

    if len(value) < 3:
        return False, "Username must be at least 3 characters"

    if len(value) > 64:
        return False, "Username must not exceed 64 characters"

    # Check for SQL/XSS first
    is_valid, error = validate_input(value, "username", max_length=64)
    if not is_valid:
        return is_valid, error

    # Format validation
    username_pattern = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._@-]*$")
    if not username_pattern.match(value):
        return False, "Username contains invalid characters"

    return True, None


def validate_email(value: str) -> tuple[bool, str | None]:
    """
    [Zero Trust] Validate email format.

    Args:
        value: Email to validate

    Returns:
        Tuple of (is_valid, error_message)
    """
    if not value:
        return False, "Email is required"

    if len(value) > 254:
        return False, "Email too long"

    # Basic email pattern
    email_pattern = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")

    if not email_pattern.match(value):
        return False, "Invalid email format"

    return True, None


# ==============================================================================
# PYDANTIC VALIDATORS (for use in schemas)
# ==============================================================================


class SecureInputMixin(BaseModel):
    """
    [Zero Trust] Mixin for Pydantic models with secure input validation.

    Usage:
        class MySchema(SecureInputMixin):
            name: str
            email: str
    """

    model_config = ConfigDict(
        str_strip_whitespace=True,
        str_max_length=1000,
    )


def secure_string_validator(max_length: int = 255) -> Callable[[Any], str]:
    """
    [Zero Trust] Create a Pydantic field validator for secure strings.

    Usage:
        class MySchema(BaseModel):
            name: str

            _validate_name = field_validator('name')(secure_string_validator(100))
    """

    def validator(v: str) -> str:
        if not isinstance(v, str):
            msg = "Must be a string"
            raise TypeError(msg)

        is_valid, error = validate_input(v, "field", max_length=max_length)
        if not is_valid:
            raise ValueError(error)

        return sanitize_string(v, max_length)

    return validator


# ==============================================================================
# EXPORTS
# ==============================================================================

__all__ = [
    # Pydantic
    "SecureInputMixin",
    # Detection functions
    "detect_command_injection",
    "detect_path_traversal",
    "detect_sql_injection",
    "detect_xss",
    # Sanitization
    "sanitize_string",
    "secure_string_validator",
    # Validation functions
    "validate_email",
    "validate_input",
    "validate_ip_address",
    "validate_mac_address",
    "validate_username",
]
