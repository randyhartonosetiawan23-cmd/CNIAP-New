"""Notification Service - CNIAP Enterprise v0.9.

Supports two notification scopes:
- **Targeted** (user_id set): visible only to the specified user.
- **Broadcast** (user_id=None): system-wide notifications visible to all users
  (e.g. "Firewall Block Applied", SOC alerts).  The frontend bell icon polls
  these alongside per-user notifications.
"""

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import or_
from sqlmodel import col, select
from structlog import get_logger

from app.domains.observability.models.notification import Notification, NotificationType

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.notification")


class NotificationService:
    """Service for managing user notifications.

    Broadcast notifications (user_id=None) are returned alongside
    per-user notifications so the UI bell icon always shows system-wide
    alerts.
    """

    # ------------------------------------------------------------------
    # CREATE
    # ------------------------------------------------------------------

    async def create_notification(
        self,
        session: AsyncSession,
        *,
        title: str,
        message: str,
        type: str = NotificationType.INFO,
        user_id: int | None = None,
        link: str | None = None,
    ) -> Notification:
        """Create a new notification.

        Args:
            user_id: Recipient user ID.  ``None`` creates a broadcast
                notification visible to every user.
        """
        notification = Notification(
            title=title,
            message=message,
            type=type,
            user_id=user_id,
            link=link,
        )
        session.add(notification)
        await session.commit()
        await session.refresh(notification)

        logger.info(
            "notification.created",
            id=str(notification.id),
            user_id=user_id,
            type=type,
        )
        return notification

    # ------------------------------------------------------------------
    # READ
    # ------------------------------------------------------------------

    async def get_recent_notifications(
        self,
        session: AsyncSession,
        user_id: int,
        limit: int = 50,
        unread_only: bool = False,
    ) -> list[Notification]:
        """Get notifications for a user **including** broadcast notifications.

        Returns both:
        1. Notifications targeted to *user_id*.
        2. Broadcast notifications (``user_id IS NULL``) – system-wide alerts.
        """
        stmt = select(Notification).where(
            or_(
                Notification.user_id == user_id,
                Notification.user_id.is_(None),  # broadcast
            )
        )

        if unread_only:
            stmt = stmt.where(not Notification.read)

        # Order by newest first
        stmt = stmt.order_by(col(Notification.timestamp).desc()).limit(limit)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def mark_as_read(
        self,
        session: AsyncSession,
        notification_id: str | uuid.UUID,
        user_id: int,
    ) -> bool:
        """Mark a specific notification as read.

        Accepts both targeted and broadcast notifications – any user can
        acknowledge a broadcast notification.
        """
        # Ensure we check ownership
        if isinstance(notification_id, str):
            try:
                notification_id = uuid.UUID(notification_id)
            except ValueError:
                return False

        # Match: (user-specific) OR (broadcast)
        stmt = select(Notification).where(
            Notification.id == notification_id,
            or_(
                Notification.user_id == user_id,
                Notification.user_id.is_(None),
            ),
        )
        result = await session.execute(stmt)
        notification = result.scalar_one_or_none()

        if not notification:
            return False

        if not notification.read:
            notification.read = True
            session.add(notification)
            await session.commit()

        return True

    async def mark_all_as_read(
        self,
        session: AsyncSession,
        user_id: int,
    ) -> int:
        """Mark all unread notifications for a user as read.

        Includes both targeted and broadcast notifications.
        """
        stmt = select(Notification).where(
            or_(
                Notification.user_id == user_id,
                Notification.user_id.is_(None),
            ),
            not Notification.read,
        )
        result = await session.execute(stmt)
        unread_notifications = result.scalars().all()

        count = 0
        for notification in unread_notifications:
            notification.read = True
            session.add(notification)
            count += 1

        if count > 0:
            await session.commit()

        return count


# Singleton
notification_service = NotificationService()
