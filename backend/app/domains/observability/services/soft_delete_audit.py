"""
Soft Delete Audit Service - Enterprise-grade deletion tracking.

[OWASP A09] Security Logging & Monitoring.
[GDPR] Data deletion audit trail for compliance.
"""


from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from structlog import get_logger

from app.domains.observability.models.audit_model import AuditLog

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.soft_delete_audit")


class SoftDeleteAuditService:
    """
    Service for tracking soft delete operations.

    Features:
    - Logs WHO deleted WHAT and WHEN
    - Stores original data snapshot for recovery
    - Supports GDPR compliance auditing
    """

    async def log_soft_delete(
        self,
        session: AsyncSession,
        *,
        entity_type: str,
        entity_id: int | str,
        deleted_by: str,
        deleted_by_id: int | None = None,
        ip_address: str | None = None,
        user_agent: str | None = None,
        original_data: dict[str, Any] | None = None,
        reason: str | None = None,
    ) -> AuditLog:
        """
        Log a soft delete operation.

        Args:
            session: Database session
            entity_type: Type of entity deleted (e.g., "AdminUser", "NAS")
            entity_id: Primary key of deleted entity
            deleted_by: Username or identifier of who deleted
            deleted_by_id: User ID if available
            ip_address: IP address of request
            user_agent: User agent string
            original_data: Snapshot of entity before deletion (for recovery)
            reason: Optional reason for deletion

        Returns:
            AuditLog entry
        """
        audit_log = AuditLog(
            action="soft_delete",
            entity_type=entity_type,
            entity_id=str(entity_id),
            user_id=deleted_by_id,
            username=deleted_by,
            ip_address=ip_address,
            user_agent=user_agent or "system",
            details={
                "original_data": original_data,
                "reason": reason,
                "deleted_at": datetime.now(UTC).isoformat(),
            },
            success=True,
            severity="warning",
        )

        session.add(audit_log)

        logger.info(
            "audit.soft_delete.logged",
            entity_type=entity_type,
            entity_id=entity_id,
            deleted_by=deleted_by,
            reason=reason,
        )

        return audit_log

    async def log_permanent_delete(
        self,
        session: AsyncSession,
        *,
        entity_type: str,
        entity_id: int | str,
        deleted_by: str,
        deleted_by_id: int | None = None,
        ip_address: str | None = None,
        reason: str = "data_retention_policy",
    ) -> AuditLog:
        """
        Log a permanent (hard) delete operation.

        Used when:
        - GDPR deletion request completed
        - Data retention policy enforced
        - Manual admin purge
        """
        audit_log = AuditLog(
            action="permanent_delete",
            entity_type=entity_type,
            entity_id=str(entity_id),
            user_id=deleted_by_id,
            username=deleted_by,
            ip_address=ip_address,
            user_agent="system",
            details={
                "reason": reason,
                "deleted_at": datetime.now(UTC).isoformat(),
                "irrecoverable": True,
            },
            success=True,
            severity="critical",
        )

        session.add(audit_log)

        logger.warning(
            "audit.permanent_delete.logged",
            entity_type=entity_type,
            entity_id=entity_id,
            deleted_by=deleted_by,
            reason=reason,
        )

        return audit_log

    async def log_restore(
        self,
        session: AsyncSession,
        *,
        entity_type: str,
        entity_id: int | str,
        restored_by: str,
        restored_by_id: int | None = None,
        ip_address: str | None = None,
    ) -> AuditLog:
        """Log a restore operation (undelete)."""
        audit_log = AuditLog(
            action="restore",
            entity_type=entity_type,
            entity_id=str(entity_id),
            user_id=restored_by_id,
            username=restored_by,
            ip_address=ip_address,
            user_agent="system",
            details={
                "restored_at": datetime.now(UTC).isoformat(),
            },
            success=True,
            severity="info",
        )

        session.add(audit_log)

        logger.info(
            "audit.restore.logged",
            entity_type=entity_type,
            entity_id=entity_id,
            restored_by=restored_by,
        )

        return audit_log


# Singleton
soft_delete_audit = SoftDeleteAuditService()
