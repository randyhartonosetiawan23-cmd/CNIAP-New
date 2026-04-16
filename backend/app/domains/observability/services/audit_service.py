"""
Audit Service - CNIAP Enterprise v2.3.0
Purpose: Security logging, IP access control, audit trail management

OWASP ASVS Compliance:
- V7.1: Security Logging
- V7.2: Log Processing
- V2.2: Anti-automation controls
- V2.8: IP-based access control

Features:
- Comprehensive audit logging for all sensitive actions
- IP whitelist/blacklist management
- Auth attempt tracking for brute force detection
- Login event forensics with geo data
"""


import ipaddress
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from sqlalchemy import func, text
from sqlmodel import select
from structlog import get_logger

from app.domains.observability.models.audit_model import (
    AuditLog,
    AuthAttempt,
    IPAccessControl,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.audit")


def utcnow() -> datetime:
    """Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class AuditService:
    """
    Service untuk Security Logging & Audit Trail.

    Provides:
    - Generic action logging (AuditLog)
    - IP access control management (IPAccessControl)
    - Auth attempt tracking (AuthAttempt)
    - Login event recording (AdminLoginEvent)
    """

    # ==========================================================================
    # AUDIT LOG (Generic Action Logging)
    # ==========================================================================

    async def log_action(
        self,
        session: AsyncSession,
        *,
        action: str,
        user_id: int | None = None,
        username: str | None = None,
        entity_type: str | None = None,
        entity_id: str | None = None,
        ip_address: str | None = None,
        user_agent: str | None = None,
        details: dict[str, Any] | None = None,
        success: bool = True,
        error_message: str | None = None,
        severity: str = "info",
    ) -> AuditLog:
        """
        Log a sensitive action to the audit trail.

        Args:
            action: Action type (e.g., 'user.create', 'role.assign', 'nas.delete')
            user_id: ID of user performing action (None for system)
            username: Username snapshot (for historical reference)
            entity_type: Type of entity affected (e.g., 'AdminUser', 'Nas')
            entity_id: ID of affected entity
            ip_address: Client IP address
            user_agent: Browser user agent
            details: Action-specific details (before/after values, parameters)
            success: Whether action completed successfully
            error_message: Error details if failed
            severity: Log level (debug, info, warning, error, critical)

        Returns:
            Created AuditLog record
        """
        # Sanitize sensitive data from details
        sanitized_details = self._sanitize_details(details or {})

        audit_log = AuditLog(
            user_id=user_id,
            username=username,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id else None,
            ip_address=ip_address,
            user_agent=user_agent,
            details=sanitized_details,
            success=success,
            error_message=error_message,
            severity=severity,
            timestamp=utcnow(),
        )

        session.add(audit_log)
        await session.commit()
        await session.refresh(audit_log)

        logger.info(
            "audit.action_logged",
            action=action,
            user=username,
            entity_type=entity_type,
            success=success,
        )

        return audit_log

    async def get_recent_logs(
        self,
        session: AsyncSession,
        *,
        limit: int = 100,
        offset: int = 0,
        user_id: int | None = None,
        action: str | list[str] | None = None,
        entity_type: str | None = None,
        severity: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[AuditLog]:
        """
        Retrieve audit logs with optional filtering.
        """
        stmt = select(AuditLog).order_by(AuditLog.timestamp.desc())

        if user_id:
            stmt = stmt.where(AuditLog.user_id == user_id)
        if action:
            if isinstance(action, list):
                stmt = stmt.where(AuditLog.action.in_(action))
            else:
                stmt = stmt.where(AuditLog.action == action)
        if entity_type:
            stmt = stmt.where(AuditLog.entity_type == entity_type)
        if severity:
            stmt = stmt.where(AuditLog.severity == severity)
        if start_date:
            stmt = stmt.where(AuditLog.timestamp >= start_date)
        if end_date:
            stmt = stmt.where(AuditLog.timestamp <= end_date)

        stmt = stmt.offset(offset).limit(limit)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_logs_count(
        self,
        session: AsyncSession,
        *,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> int:
        """Get total count of audit logs for pagination."""
        stmt = select(func.count(AuditLog.id))

        if start_date:
            stmt = stmt.where(AuditLog.timestamp >= start_date)
        if end_date:
            stmt = stmt.where(AuditLog.timestamp <= end_date)

        result = await session.execute(stmt)
        return result.scalar() or 0

    def _sanitize_details(self, details: dict[str, Any]) -> dict[str, Any]:
        """Remove sensitive data from audit log details."""
        sensitive_keys = {
            "password",
            "secret",
            "token",
            "key",
            "credential",
            "pass",
            "auth_token",
            "access_token",
            "refresh_token",
        }

        sanitized = {}
        for k, v in details.items():
            if any(s in k.lower() for s in sensitive_keys):
                sanitized[k] = "********"
            elif isinstance(v, dict):
                sanitized[k] = self._sanitize_details(v)
            else:
                sanitized[k] = v

        return sanitized

    # ==========================================================================
    # IP ACCESS CONTROL
    # ==========================================================================

    async def check_ip_access(
        self,
        session: AsyncSession,
        ip_address: str,
        role: str | None = None,
    ) -> tuple[bool, str | None]:
        """
        Check if an IP is allowed to access based on whitelist/blacklist rules.

        Args:
            ip_address: IP to check
            role: Optional role to check role-specific rules

        Returns:
            (is_allowed, reason)
        """
        try:
            client_ip = ipaddress.ip_address(ip_address)
        except ValueError:
            return False, "Invalid IP address format"

        # Get all active rules
        stmt = select(IPAccessControl).where(IPAccessControl.is_active)
        result = await session.execute(stmt)
        rules = list(result.scalars().all())

        if not rules:
            # No rules configured, allow by default
            return True, None

        # Check blacklist first (deny takes precedence)
        for rule in rules:
            if rule.rule_type != "blacklist":
                continue
            if rule.applies_to_role and rule.applies_to_role != role:
                continue
            if self._ip_matches_rule(client_ip, rule.ip_address):
                return (
                    False,
                    f"IP blocked by rule: {rule.description or rule.ip_address}",
                )

        # Check whitelist
        whitelist_rules = [r for r in rules if r.rule_type == "whitelist"]
        if not whitelist_rules:
            # No whitelist, allow by default
            return True, None

        # Check if IP matches any whitelist rule
        for rule in whitelist_rules:
            if rule.applies_to_role and rule.applies_to_role != role:
                continue
            if self._ip_matches_rule(client_ip, rule.ip_address):
                return True, None

        return False, "IP not in whitelist"

    def _ip_matches_rule(
        self,
        client_ip: ipaddress.IPv4Address | ipaddress.IPv6Address,
        rule_ip: str,
    ) -> bool:
        """Check if client IP matches rule (single IP or CIDR)."""
        try:
            if "/" in rule_ip:
                # CIDR notation
                network = ipaddress.ip_network(rule_ip, strict=False)
                return client_ip in network
            # Single IP
            return client_ip == ipaddress.ip_address(rule_ip)
        except ValueError:
            return False

    async def add_ip_rule(
        self,
        session: AsyncSession,
        *,
        ip_address: str,
        rule_type: str,
        description: str | None = None,
        applies_to_role: str | None = None,
        created_by: str | None = None,
    ) -> IPAccessControl:
        """
        Add a new IP access control rule.

        Args:
            ip_address: IP or CIDR range
            rule_type: 'whitelist' or 'blacklist'
            description: Human-readable purpose
            applies_to_role: Optional role restriction
            created_by: Admin username

        Returns:
            Created IPAccessControl record
        """
        if rule_type not in ("whitelist", "blacklist"):
            msg = "rule_type must be 'whitelist' or 'blacklist'"
            raise ValueError(msg)

        # Validate IP/CIDR format
        try:
            if "/" in ip_address:
                ipaddress.ip_network(ip_address, strict=False)
            else:
                ipaddress.ip_address(ip_address)
        except ValueError as e:
            msg = f"Invalid IP address format: {e}"
            raise ValueError(msg) from e

        rule = IPAccessControl(
            ip_address=ip_address,
            rule_type=rule_type,
            description=description,
            applies_to_role=applies_to_role,
            is_active=True,
            created_by=created_by,
            created_at=utcnow(),
        )

        session.add(rule)
        await session.commit()
        await session.refresh(rule)

        logger.info(
            "audit.ip_rule_added",
            ip=ip_address,
            type=rule_type,
            role=applies_to_role,
            by=created_by,
        )

        return rule

    async def remove_ip_rule(
        self,
        session: AsyncSession,
        rule_id: int,
    ) -> bool:
        """Remove an IP access control rule."""
        rule = await session.get(IPAccessControl, rule_id)
        if not rule:
            return False

        await session.delete(rule)
        await session.commit()

        logger.info("audit.ip_rule_removed", rule_id=rule_id)
        return True

    async def get_ip_rules(
        self,
        session: AsyncSession,
        *,
        rule_type: str | None = None,
        is_active: bool | None = None,
    ) -> list[IPAccessControl]:
        """Get IP access control rules with optional filtering."""
        stmt = select(IPAccessControl).order_by(IPAccessControl.created_at.desc())

        if rule_type:
            stmt = stmt.where(IPAccessControl.rule_type == rule_type)
        if is_active is not None:
            stmt = stmt.where(IPAccessControl.is_active == is_active)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    # ==========================================================================
    # AUTH ATTEMPT TRACKING (Brute Force Detection)
    # ==========================================================================

    async def record_auth_attempt(
        self,
        session: AsyncSession,
        *,
        username: str | None,
        user_id: int | None = None,
        ip_address: str,
        user_agent: str | None = None,
        success: bool,
        failure_reason: str | None = None,
        mfa_required: bool = False,
        mfa_success: bool | None = None,
        risk_score: int = 0,
        risk_factors: dict[str, Any] | None = None,
    ) -> AuthAttempt:
        """
        Record a login attempt for security analysis.
        """
        attempt = AuthAttempt(
            username=username,
            user_id=user_id,
            ip_address=ip_address,
            user_agent=user_agent,
            success=success,
            failure_reason=failure_reason,
            mfa_required=mfa_required,
            mfa_success=mfa_success,
            risk_score=risk_score,
            risk_factors=risk_factors or {},
            attempted_at=utcnow(),
        )

        session.add(attempt)
        await session.commit()
        await session.refresh(attempt)

        return attempt

    async def get_recent_failed_attempts(
        self,
        session: AsyncSession,
        *,
        username: str | None = None,
        ip_address: str | None = None,
        window_minutes: int = 15,
    ) -> int:
        """
        Count recent failed login attempts for rate limiting.

        Args:
            username: Filter by username
            ip_address: Filter by IP
            window_minutes: Time window to check

        Returns:
            Count of failed attempts
        """
        cutoff = utcnow() - timedelta(minutes=window_minutes)

        stmt = select(func.count(AuthAttempt.id)).where(
            AuthAttempt.attempted_at >= cutoff,
            not AuthAttempt.success,
        )

        if username:
            stmt = stmt.where(AuthAttempt.username == username)
        if ip_address:
            stmt = stmt.where(AuthAttempt.ip_address == ip_address)

        result = await session.execute(stmt)
        return result.scalar() or 0

    async def is_rate_limited(
        self,
        session: AsyncSession,
        username: str | None = None,
        ip_address: str | None = None,
    ) -> tuple[bool, str | None]:
        """
        Check if login should be rate limited.

        Rules:
        - Max 5 failed attempts per username in 15 minutes
        - Max 10 failed attempts per IP in 15 minutes

        Returns:
            (is_limited, reason)
        """
        if username:
            user_attempts = await self.get_recent_failed_attempts(
                session,
                username=username,
            )
            if user_attempts >= 5:
                return True, f"Too many failed attempts for user '{username}'"

        if ip_address:
            ip_attempts = await self.get_recent_failed_attempts(
                session,
                ip_address=ip_address,
            )
            if ip_attempts >= 10:
                return True, f"Too many failed attempts from IP '{ip_address}'"

        return False, None

    # ==========================================================================
    # CLEANUP (GDPR Compliance)
    # ==========================================================================

    async def cleanup_old_logs(
        self,
        session: AsyncSession,
        *,
        retention_days: int = 365,
        batch_size: int = 1000,
    ) -> int:
        """
        Delete old audit logs for GDPR compliance.

        Args:
            retention_days: Keep logs for this many days
            batch_size: Max records to delete per call

        Returns:
            Number of records deleted
        """
        cutoff = utcnow() - timedelta(days=retention_days)

        stmt = text(
            """
            DELETE FROM audit_logs
            WHERE id IN (
                SELECT id FROM audit_logs
                WHERE timestamp < :cutoff
                LIMIT :batch_size
            )
        """,
        )

        result = await session.execute(
            stmt,
            {"cutoff": cutoff, "batch_size": batch_size},
        )
        await session.commit()

        deleted = result.rowcount or 0
        if deleted > 0:
            logger.info("audit.cleanup_completed", deleted=deleted, cutoff=str(cutoff))

        return deleted


# Singleton instance
audit_service = AuditService()
