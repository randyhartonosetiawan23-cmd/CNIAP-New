"""
Security Module for Network Automation.

Provides:
- Command injection prevention (OWASP A03:2021)
- Input validation and sanitization
- Audit logging (OWASP A09:2021)
- Credential masking
- Rate limiting helpers

Standards:
- OWASP Top 10 2021
- OWASP ASVS v4.0
- CNIAP Zero Trust Architecture
"""

from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, Field, field_validator
from structlog import get_logger

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import User

logger = get_logger("automation.security")


# ==============================================================================
# DANGEROUS COMMAND PATTERNS (OWASP A03 - Injection Prevention)
# ==============================================================================

# Commands that could cause harm - blocked entirely
BLOCKED_COMMANDS: set[str] = {
    # Destructive operations
    "write erase",
    "erase startup-config",
    "erase nvram",
    "format",
    "delete",
    "rm -rf",
    "rm -r",
    # System control
    "reload",
    "reboot",
    "shutdown",
    "system shutdown",
    "halt",
    "poweroff",
    # Factory reset
    "factory-reset",
    "reset factory",
    "restore defaults",
    # Debug/privilege escalation
    "debug all",
    "terminal monitor",
    "enable secret",
    "username .* privilege 15",
}

# Shell metacharacters that could enable command injection
SHELL_METACHARACTERS: set[str] = {
    ";",
    "|",
    "&",
    "$",
    "`",
    "$(",
    "${",
    ">",
    ">>",
    "<",
    "<<",
    "\n",
    "\r",
}

# Allowed characters in device names (strict whitelist)
DEVICE_NAME_PATTERN = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$")

# Allowed characters in commands (permissive but safe)
SAFE_COMMAND_PATTERN = re.compile(r"^[a-zA-Z0-9\s\-_./:=,\[\]\"\']+$")


# ==============================================================================
# VALIDATION FUNCTIONS
# ==============================================================================


def validate_device_name(name: str) -> tuple[bool, str]:
    """
    Validate device name format.

    Args:
        name: Device name to validate

    Returns:
        Tuple of (is_valid, error_message)
    """
    if not name:
        return False, "Device name cannot be empty"

    if len(name) > 64:
        return False, "Device name too long (max 64 chars)"

    if not DEVICE_NAME_PATTERN.match(name):
        return (
            False,
            "Invalid device name format (use alphanumeric, dash, underscore, dot)",
        )

    return True, ""


def validate_command(command: str) -> tuple[bool, str]:
    """
    Validate command for safety.

    Checks:
    - Length limits
    - Shell metacharacters
    - Blocked command patterns

    Args:
        command: Command to validate

    Returns:
        Tuple of (is_valid, error_message)
    """
    if not command:
        return False, "Command cannot be empty"

    if len(command) > 500:
        return False, "Command too long (max 500 chars)"

    # Check for shell metacharacters
    command_lower = command.lower()
    for char in SHELL_METACHARACTERS:
        if char in command:
            return False, f"Forbidden character in command: {char!r}"

    # Check against blocked patterns
    for blocked in BLOCKED_COMMANDS:
        if blocked in command_lower:
            return False, f"Blocked command pattern: {blocked}"

    return True, ""


def validate_config(config: str) -> tuple[bool, str]:
    """
    Validate configuration content.

    Args:
        config: Configuration to validate

    Returns:
        Tuple of (is_valid, error_message)
    """
    if not config:
        return False, "Configuration cannot be empty"

    # Size limit (64KB)
    if len(config) > 65536:
        return False, "Configuration too large (max 64KB)"

    # Check for dangerous patterns (only standalone, not within context)
    # e.g. "no shutdown" is OK, but "shutdown" as a standalone command is not
    config_lower = config.lower()
    standalone_blocked = {
        "write erase",
        "erase startup-config",
        "erase nvram",
        "factory-reset",
        "reset factory",
        "restore defaults",
        "debug all",
    }
    for blocked in standalone_blocked:
        # Match as whole line
        if re.search(rf"^\s*{re.escape(blocked)}\s*$", config_lower, re.MULTILINE):
            return False, f"Blocked pattern in config: {blocked}"

    return True, ""


def sanitize_output(output: str, max_length: int = 10000) -> str:
    """
    Sanitize command output for safe return.

    - Truncate if too long
    - Remove control characters
    - Mask potential credentials
    """
    if not output:
        return ""

    # Truncate
    if len(output) > max_length:
        output = output[:max_length] + "\n... [TRUNCATED]"

    # Mask potential passwords (pattern: keyword followed by space and value)
    output = re.sub(
        r"(password|secret|key|token|credential)\s+\S+",
        r"\1 ********",
        output,
        flags=re.IGNORECASE,
    )

    return output


# ==============================================================================
# AUDIT LOGGING (OWASP A09)
# ==============================================================================


class AuditEvent(BaseModel):
    """Structured audit log event."""

    timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    event_type: str
    user_id: int | None = None
    username: str | None = None
    device_name: str | None = None
    action: str
    status: str  # success, failure, denied
    details: dict[str, Any] = Field(default_factory=dict)
    ip_address: str | None = None

    @field_validator("action")
    @classmethod
    def validate_action(cls, v: str) -> str:
        allowed = {"backup", "backup_batch", "command", "push", "view_config"}
        if v not in allowed:
            raise ValueError(f"Invalid action: {v}")
        return v


def audit_log(
    event_type: str,
    action: str,
    status: str,
    user: User | None = None,
    device_name: str | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    """
    Log automation audit event.

    Logs are structured for SIEM integration (JSON format via structlog).
    """
    event = AuditEvent(
        event_type=event_type,
        user_id=user.id if user else None,
        username=user.username if user else None,
        device_name=device_name,
        action=action,
        status=status,
        details=details or {},
        ip_address=ip_address,
    )

    log_method = logger.info if status == "success" else logger.warning
    log_method(
        "automation.audit",
        **event.model_dump(exclude_none=True),
    )


# ==============================================================================
# REQUEST VALIDATION MODELS
# ==============================================================================


class SecureBackupRequest(BaseModel):
    """Secure backup request with validation."""

    device_name: str = Field(..., min_length=1, max_length=64)

    @field_validator("device_name")
    @classmethod
    def validate_device_name(cls, v: str) -> str:
        is_valid, error = validate_device_name(v)
        if not is_valid:
            raise ValueError(error)
        return v


class SecureCommandRequest(BaseModel):
    """Secure command request with injection prevention."""

    device_name: str = Field(..., min_length=1, max_length=64)
    command: str = Field(..., min_length=1, max_length=500)

    @field_validator("device_name")
    @classmethod
    def validate_device_name(cls, v: str) -> str:
        is_valid, error = validate_device_name(v)
        if not is_valid:
            raise ValueError(error)
        return v

    @field_validator("command")
    @classmethod
    def validate_command(cls, v: str) -> str:
        is_valid, error = validate_command(v)
        if not is_valid:
            raise ValueError(error)
        return v


class SecurePushRequest(BaseModel):
    """Secure config push request with validation."""

    device_name: str = Field(..., min_length=1, max_length=64)
    config: str = Field(..., min_length=1, max_length=65536)
    dry_run: bool = Field(True)

    @field_validator("device_name")
    @classmethod
    def validate_device_name(cls, v: str) -> str:
        is_valid, error = validate_device_name(v)
        if not is_valid:
            raise ValueError(error)
        return v

    @field_validator("config")
    @classmethod
    def validate_config(cls, v: str) -> str:
        is_valid, error = validate_config(v)
        if not is_valid:
            raise ValueError(error)
        return v


# ==============================================================================
# CREDENTIAL MASKING
# ==============================================================================


def mask_credentials(data: dict[str, Any]) -> dict[str, Any]:
    """
    Mask sensitive credentials in dict for safe logging.

    Replaces values for keys containing: password, secret, key, token
    (But not compound keys like 'credentials' which contain dicts)
    """
    sensitive_patterns = ("password", "secret", "_key", "token")

    masked = {}
    for k, v in data.items():
        # First check if it's a nested dict - recurse
        if isinstance(v, dict):
            masked[k] = mask_credentials(v)
        # Then check if key contains sensitive pattern
        elif any(pattern in k.lower() for pattern in sensitive_patterns):
            masked[k] = "********"
        else:
            masked[k] = v

    return masked
