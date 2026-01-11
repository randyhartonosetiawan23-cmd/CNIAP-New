"""
Logging Utilities - Campus NMS vNext.

Standard: OWASP ASVS V7 (Logging and Monitoring).
Features:
- Structlog configuration
- IP Address Anonymization (GDPR compliance)
- Sensitive data masking
"""

import hashlib
from collections.abc import MutableMapping
from typing import Any

import structlog

from app.core.config import settings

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


class IPAnonymizer:
    """
    Structlog processor to hash IP addresses in log events for GDPR compliance.

    Features:
    - Recursively traverses dictionaries to find nested IP fields.
    - Hashes IP addresses using SHA-256 with a salt.
    - Truncates hash to 8 characters for readability (collisions unlikely in this context).
    """

    def __init__(self, salt: str = "campus-nms-salt"):
        self.salt = salt

    def __call__(
        self, logger: Any, name: str, event_dict: MutableMapping[str, Any]
    ) -> MutableMapping[str, Any]:
        return self._process_dict(event_dict)

    def _hash_ip(self, ip: str) -> str:
        """Hash IP with salt and return first 8 chars."""
        if not isinstance(ip, str):
            return ip

        # Optimization: Don't hash if it looks like it's already hashed (optional, skipping for safety)
        # Also skip localhost typically, but user said "for all in log"

        raw = f"{self.salt}:{ip}"
        return hashlib.sha256(raw.encode()).hexdigest()[:8]

    def _process_dict(self, data: MutableMapping[str, Any]) -> MutableMapping[str, Any]:
        """Recursively process dictionary."""
        for key, value in data.items():
            # Handle bytes
            # Handle bytes
            current_val = value
            if isinstance(value, bytes):
                try:
                    data[key] = value.decode("utf-8")
                except UnicodeDecodeError:
                    data[key] = str(value)
                # If decoded, it's now a string, so check for IP masking below
                current_val = data[key]

            # Check if key is sensitive
            if key.lower() in SENSITIVE_IP_KEYS and isinstance(current_val, str):
                data[key] = self._hash_ip(current_val)

            # Recurse if value is dict
            elif isinstance(current_val, dict):
                data[key] = self._process_dict(current_val)

            # Handle list of dicts (common in some logs)
            elif isinstance(current_val, list):
                new_list = []
                for item in current_val:
                    if isinstance(item, dict):
                        new_list.append(self._process_dict(item))
                    elif isinstance(item, bytes):
                        try:
                            new_list.append(item.decode("utf-8"))
                        except UnicodeDecodeError:
                            new_list.append(str(item))
                    else:
                        new_list.append(item)
                data[key] = new_list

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
    """
    Structlog processor to mask sensitive values (passwords, tokens) in log events.
    Replaces values with '***REDACTED***'.
    """

    def __call__(
        self, logger: Any, name: str, event_dict: MutableMapping[str, Any]
    ) -> MutableMapping[str, Any]:
        return self._process_dict(event_dict)

    def _process_dict(self, data: MutableMapping[str, Any]) -> MutableMapping[str, Any]:
        """Recursively process dictionary."""
        for key, value in data.items():
            # Handle bytes (prevent JSON serialization error)
            if isinstance(value, bytes):
                try:
                    data[key] = value.decode("utf-8")
                except UnicodeDecodeError:
                    data[key] = str(value)
                continue

            # Check if key is sensitive
            if isinstance(key, str) and any(s in key.lower() for s in SENSITIVE_KEYS):
                data[key] = "***REDACTED***"

            # Recurse if value is dict
            elif isinstance(value, dict):
                data[key] = self._process_dict(value)

            # Handle list of dicts
            elif isinstance(value, list):
                new_list = []
                for item in value:
                    if isinstance(item, dict):
                        new_list.append(self._process_dict(item))
                    elif isinstance(item, bytes):
                        try:
                            new_list.append(item.decode("utf-8"))
                        except UnicodeDecodeError:
                            new_list.append(str(item))
                    else:
                        new_list.append(item)
                data[key] = new_list

        return data


def setup_logging() -> None:
    """
    Configure Structlog for Campus NMS.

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
