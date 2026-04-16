"""
Escalation Rules Service.

Manages alert escalation tiers and notifications.
[OWASP A09] All escalations logged.
"""


from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import select
from structlog import get_logger

from app.domains.automation.models.escalation_model import (
    AlertEscalation,
    EscalationLevel,
    EscalationRule,
)
from app.domains.observability.models.monitoring_model import MonitoringAlert
from app.tasks.notifications import send_alert_email_task

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.escalation")


class EscalationService:
    """
    Alert Escalation Management.

    Handles:
    - Rule CRUD
    - Escalation processing
    - Notification dispatch
    """

    # ==========================================================================
    # RULE CRUD
    # ==========================================================================

    async def create_rule(
        self,
        session: AsyncSession,
        *,
        name: str,
        severity_filter: list[str],
        l1_contacts: list[str],
        l2_contacts: list[str] | None = None,
        l3_contacts: list[str] | None = None,
        l4_contacts: list[str] | None = None,
        l1_delay: int = 0,
        l2_delay: int = 15,
        l3_delay: int = 60,
        l4_delay: int = 240,
        created_by: str | None = None,
    ) -> EscalationRule:
        """Create a new escalation rule."""
        rule = EscalationRule(
            name=name,
            severity_filter=severity_filter,
            l1_contacts=l1_contacts,
            l2_contacts=l2_contacts or [],
            l3_contacts=l3_contacts or [],
            l4_contacts=l4_contacts or [],
            l1_delay_minutes=l1_delay,
            l2_delay_minutes=l2_delay,
            l3_delay_minutes=l3_delay,
            l4_delay_minutes=l4_delay,
            created_by=created_by,
        )

        session.add(rule)
        await session.commit()
        await session.refresh(rule)

        logger.info("escalation.rule.created", rule_id=rule.id, name=name)
        return rule

    async def get_rules(
        self,
        session: AsyncSession,
        *,
        active_only: bool = True,
    ) -> list[EscalationRule]:
        """Get all escalation rules."""
        stmt = select(EscalationRule)
        if active_only:
            stmt = stmt.where(EscalationRule.is_active)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def get_rule(
        self,
        session: AsyncSession,
        rule_id: int,
    ) -> EscalationRule | None:
        """Get a specific rule by ID."""
        return await session.get(EscalationRule, rule_id)

    async def delete_rule(
        self,
        session: AsyncSession,
        rule_id: int,
    ) -> bool:
        """Soft-delete a rule (set inactive)."""
        rule = await session.get(EscalationRule, rule_id)
        if not rule:
            return False

        rule.is_active = False
        session.add(rule)
        await session.commit()

        logger.info("escalation.rule.deleted", rule_id=rule_id)
        return True

    # ==========================================================================
    # ESCALATION PROCESSING
    # ==========================================================================

    async def process_alert(
        self,
        session: AsyncSession,
        alert: MonitoringAlert,
    ) -> AlertEscalation | None:
        """
        Find matching rule and create escalation for alert.
        """
        # Find matching rule
        rules = await self.get_rules(session, active_only=True)

        matching_rule = None
        for rule in rules:
            if alert.severity.value in rule.severity_filter:
                matching_rule = rule
                break

        if not matching_rule:
            logger.debug("escalation.no_matching_rule", alert_id=alert.id)
            return None

        # Create escalation record
        escalation = AlertEscalation(
            alert_id=alert.id,
            rule_id=matching_rule.id,
            current_level=EscalationLevel.L1,
            l1_notified_at=datetime.now(UTC),
        )

        session.add(escalation)
        await session.commit()
        await session.refresh(escalation)

        # Send L1 notification
        await self._send_escalation_notification(
            level=EscalationLevel.L1,
            contacts=matching_rule.l1_contacts,
            alert=alert,
        )

        logger.info(
            "escalation.created",
            escalation_id=escalation.id,
            alert_id=alert.id,
            rule=matching_rule.name,
        )

        return escalation

    async def check_and_escalate(
        self,
        session: AsyncSession,
    ) -> int:
        """
        Check all active escalations and escalate if needed.

        Returns number of escalations performed.
        Called periodically by scheduler.
        """
        # Get active escalations
        stmt = select(AlertEscalation).where(not AlertEscalation.is_resolved)
        result = await session.execute(stmt)
        escalations = result.scalars().all()

        escalated_count = 0

        for esc in escalations:
            rule = await self.get_rule(session, esc.rule_id)
            if not rule:
                continue

            now = datetime.now(UTC)

            # Check if we need to escalate to next level
            if esc.current_level == EscalationLevel.L1:
                if esc.l1_notified_at:
                    threshold = esc.l1_notified_at + timedelta(
                        minutes=rule.l2_delay_minutes,
                    )
                    if now >= threshold and rule.l2_contacts:
                        await self._escalate_to_level(
                            session,
                            esc,
                            rule,
                            EscalationLevel.L2,
                        )
                        escalated_count += 1

            elif esc.current_level == EscalationLevel.L2:
                if esc.l2_notified_at:
                    threshold = esc.l2_notified_at + timedelta(
                        minutes=rule.l3_delay_minutes,
                    )
                    if now >= threshold and rule.l3_contacts:
                        await self._escalate_to_level(
                            session,
                            esc,
                            rule,
                            EscalationLevel.L3,
                        )
                        escalated_count += 1

            elif esc.current_level == EscalationLevel.L3:
                if esc.l3_notified_at:
                    threshold = esc.l3_notified_at + timedelta(
                        minutes=rule.l4_delay_minutes,
                    )
                    if now >= threshold and rule.l4_contacts:
                        await self._escalate_to_level(
                            session,
                            esc,
                            rule,
                            EscalationLevel.L4,
                        )
                        escalated_count += 1

        return escalated_count

    async def _escalate_to_level(
        self,
        session: AsyncSession,
        escalation: AlertEscalation,
        rule: EscalationRule,
        level: EscalationLevel,
    ) -> None:
        """Escalate to a specific level."""
        escalation.current_level = level

        now = datetime.now(UTC)
        if level == EscalationLevel.L2:
            escalation.l2_notified_at = now
            contacts = rule.l2_contacts
        elif level == EscalationLevel.L3:
            escalation.l3_notified_at = now
            contacts = rule.l3_contacts
        elif level == EscalationLevel.L4:
            escalation.l4_notified_at = now
            contacts = rule.l4_contacts
        else:
            return

        session.add(escalation)
        await session.commit()

        # Get alert for notification
        alert = await session.get(MonitoringAlert, escalation.alert_id)
        if alert:
            await self._send_escalation_notification(
                level=level,
                contacts=contacts,
                alert=alert,
            )

        logger.info(
            "escalation.level_up",
            escalation_id=escalation.id,
            level=level.value,
        )

    async def _send_escalation_notification(
        self,
        level: EscalationLevel,
        contacts: list[str],
        alert: MonitoringAlert,
    ) -> None:
        """Send escalation notification via email."""
        if not contacts:
            return

        # Use TaskIQ to send async
        await send_alert_email_task.kiq(
            to=contacts,
            alert_title=f"[{level.value.upper()}] {alert.title}",
            severity=alert.severity.value,
            host=alert.host,
            details={
                "escalation_level": level.value,
                "alert_id": alert.id,
                "triggered_at": str(alert.triggered_at),
            },
        )

    async def resolve_escalation(
        self,
        session: AsyncSession,
        alert_id: int,
    ) -> bool:
        """Mark escalation as resolved when alert is resolved."""
        stmt = select(AlertEscalation).where(
            AlertEscalation.alert_id == alert_id,
            not AlertEscalation.is_resolved,
        )
        result = await session.execute(stmt)
        escalation = result.scalar_one_or_none()

        if not escalation:
            return False

        escalation.is_resolved = True
        escalation.resolved_at = datetime.now(UTC)
        session.add(escalation)
        await session.commit()

        logger.info("escalation.resolved", escalation_id=escalation.id)
        return True


# Singleton
escalation_service = EscalationService()
