"""Logging Utilities - CNIAP Enterprise v0.9.

Standard: OWASP ASVS V7 (Logging and Monitoring).
Features:
- Structlog configuration
- IP Address Anonymization (GDPR compliance)
- Sensitive data masking
"""

import hashlib
from typing import TYPE_CHECKING, Any

import structlog

from app.core.config import settings

if TYPE_CHECKING:
    from collections.abc import MutableMapping

# List of keys that likely contain IP addresses
SENSITIVE_IP_KEYS = {
    "ip",
    "src_ip",
    "dst_ip",
    "source_ip",
    "dest_ip",
    "destination_ip",
    "nas_ip",
    "framed_ip",
    "framed_ip_address",
    "client_ip",
    "remote_addr",
    "ip_address",
    "host_ip",
}


# [2026-05-13] Antigravity
# CHANGE  : Refactored SecretMasker and IPAnonymizer processors to return deep copies of log payload graphs rather than mutating original objects in-place.
# REASON  : Passing live dictionaries (like API payloads) as kwargs to structlog calls caused inline mutation of fields (e.g., password -> ***REDACTED***) prior to downstream execution.
# IMPACT  : API integration layers and general structlog events.
class IPAnonymizer:
    """Structlog processor to hash IP addresses in log events for GDPR compliance.

    Features:
    - Recursively traverses dictionaries to find nested IP fields.
    - Hashes IP addresses using SHA-256 with a salt.
    - Truncates hash to 8 chars for readability (collisions rare).
    """

    def __init__(self, salt: str = "campus-nms-salt") -> None:
        self.salt = salt

    def __call__(
        self,
        logger: Any,
        name: str,
        event_dict: MutableMapping[str, Any],
    ) -> MutableMapping[str, Any]:
        return self._process_dict(event_dict)

    def _hash_ip(self, ip: str) -> str:
        """Hash IP with salt and return first 8 chars."""
        if not isinstance(ip, str):
            return ip

        # Note: Don't skip any IPs - hash all for complete GDPR compliance

        raw = f"{self.salt}:{ip}"
        return hashlib.sha256(raw.encode()).hexdigest()[:8]

    def _process_dict(self, data: Any) -> Any:
        """Recursively process dictionary or collection without mutating original data."""
        if isinstance(data, dict):
            new_dict = {}
            for key, value in data.items():
                current_val = value
                if isinstance(value, bytes):
                    try:
                        current_val = value.decode("utf-8")
                    except UnicodeDecodeError:
                        current_val = str(value)

                if isinstance(key, str) and key.lower() in SENSITIVE_IP_KEYS and isinstance(current_val, str):
                    new_dict[key] = self._hash_ip(current_val)
                elif isinstance(current_val, dict | list):
                    new_dict[key] = self._process_dict(current_val)
                else:
                    new_dict[key] = current_val
            return new_dict

        elif isinstance(data, list):
            new_list = []
            for item in data:
                if isinstance(item, bytes):
                    try:
                        new_list.append(item.decode("utf-8"))
                    except UnicodeDecodeError:
                        new_list.append(str(item))
                elif isinstance(item, dict | list):
                    new_list.append(self._process_dict(item))
                else:
                    new_list.append(item)
            return new_list

        return data


# List of keys that MUST be redacted
SENSITIVE_KEYS = {
    "password",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "client_secret",
    "api_key",
    "credential",
    "credentials",
    "private_key",
}


class SecretMasker:
    """Structlog processor to mask sensitive values (passwords, tokens) in log events.
    Replaces values with '***REDACTED***'.
    """

    def __call__(
        self,
        logger: Any,
        name: str,
        event_dict: MutableMapping[str, Any],
    ) -> MutableMapping[str, Any]:
        return self._process_dict(event_dict)

    def _process_dict(self, data: Any) -> Any:
        """Recursively process dictionary or collection without mutating original data."""
        if isinstance(data, dict):
            new_dict = {}
            for key, value in data.items():
                current_val = value
                if isinstance(value, bytes):
                    try:
                        current_val = value.decode("utf-8")
                    except UnicodeDecodeError:
                        current_val = str(value)

                if isinstance(key, str) and any(s in key.lower() for s in SENSITIVE_KEYS):
                    new_dict[key] = "***REDACTED***"
                elif isinstance(current_val, dict | list):
                    new_dict[key] = self._process_dict(current_val)
                else:
                    new_dict[key] = current_val
            return new_dict

        elif isinstance(data, list):
            new_list = []
            for item in data:
                if isinstance(item, bytes):
                    try:
                        new_list.append(item.decode("utf-8"))
                    except UnicodeDecodeError:
                        new_list.append(str(item))
                elif isinstance(item, dict | list):
                    new_list.append(self._process_dict(item))
                else:
                    new_list.append(item)
            return new_list

        return data


def setup_logging() -> None:
    """Configure Structlog for CNIAP Enterprise.

    Security:
    - SecretMasker: Redacts passwords/tokens in real-time (ALWAYS ON).
    - IPs are left raw for operational visibility (cleaned up later).
    """
    processors = [
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.StackInfoRenderer(),
        structlog.dev.set_exc_info,
        structlog.processors.TimeStamper(fmt="iso"),
        SecretMasker(),  # <--- Our custom masker
    ]

    # JSON rendering for production/structured logs
    if settings.LOG_STRUCTURED:
        processors.append(structlog.processors.JSONRenderer())
    else:
        # Console rendering for development
        processors.append(structlog.dev.ConsoleRenderer())

    structlog.configure(
        processors=processors,
        logger_factory=structlog.PrintLoggerFactory(),
        wrapper_class=structlog.make_filtering_bound_logger(settings.LOG_LEVEL),
        cache_logger_on_first_use=True,
    )
