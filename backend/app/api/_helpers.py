"""
Internal helper functions for API dependencies.

These functions are extracted to reduce cyclomatic complexity
of main dependency functions.
"""

from __future__ import annotations

import ipaddress
from typing import TYPE_CHECKING

from fastapi import HTTPException, status
from structlog import get_logger

from app.core.config import settings

if TYPE_CHECKING:
    from app.domains.identity.models.user_model import AdminUser

logger = get_logger("app.api.deps._helpers")


def _check_ip_whitelist(client_ip: str) -> bool:
    """
    [INTERNAL] Check if IP is in whitelist.

    Returns:
        True if IP is allowed

    Raises:
        HTTPException: If IP is not whitelisted or invalid format
    """
    ip_allowed = False
    try:
        client_ip_obj = ipaddress.ip_address(client_ip)
        for allowed_range in settings.ALLOWED_IP_RANGES:
            if client_ip_obj in ipaddress.ip_network(allowed_range):
                ip_allowed = True
                break
    except ValueError as err:
        logger.warning(
            "security.invalid_ip_format",
            client_ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid request source",
        ) from err

    if not ip_allowed:
        logger.warning(
            "security.ip_not_whitelisted",
            client_ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied from IP: {client_ip}",
        )

    return True


def _check_ip_blacklist(client_ip: str) -> None:
    """
    [INTERNAL] Check if IP is in blacklist.

    Raises:
        HTTPException: If IP is blacklisted
    """
    try:
        client_ip_obj = ipaddress.ip_address(client_ip)
        for blocked_range in settings.BLOCKED_IP_RANGES:
            if client_ip_obj in ipaddress.ip_network(blocked_range):
                logger.warning(
                    "security.ip_blacklisted",
                    client_ip=client_ip,
                    blocked_range=blocked_range,
                )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied",
                )
    except ValueError:
        # Invalid IP format - log but don't raise (already validated in whitelist)
        logger.debug("security.ip_blacklist_check_skipped", client_ip=client_ip)


def _validate_user_status(user: AdminUser, client_ip: str | None) -> None:
    """
    [INTERNAL] Validate user account status.

    Args:
        user: AdminUser object to validate
        client_ip: Client IP address for audit logging

    Raises:
        HTTPException: If user is deleted, inactive, or locked
    """
    if user.is_deleted:
        logger.warning(
            "auth.deleted_user_attempt",
            user_id=str(user.id),
            client_ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account no longer exists",
        )

    if not user.is_active:
        logger.warning(
            "auth.inactive_user_attempt",
            user_id=str(user.id),
            client_ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )

    if user.is_locked:
        logger.warning(
            "auth.locked_user_attempt",
            user_id=str(user.id),
            locked_until=str(user.locked_until),
            client_ip=client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is locked due to security policy",
        )
