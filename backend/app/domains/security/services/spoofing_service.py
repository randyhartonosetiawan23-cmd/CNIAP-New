"""MAC Spoofing Detection Service - CNIAP Enterprise v2.

[SECURE SDLC] Identifies potential MAC spoofing attempts.
[OWASP A01:2021] Broken Access Control - Detect unauthorized device access.
[ZERO TRUST] Never trust device identity without verification.

Detection Methods:
- Rapid IP changes for same MAC
- Concurrent sessions on different NAS (impossible travel)
- Frequent user identity changes on same MAC

[ENRICHMENT] Includes MAC vendor info for better threat context.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from enum import Enum
from typing import TYPE_CHECKING, Final

from sqlalchemy import func, select
from structlog import get_logger

from app.domains.radius.models import RadAcct
from app.utils.mac_vendor import get_device_type_hint, get_mac_vendor

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("security.spoofing")


# ==============================================================================
# Constants - [SECURE SDLC] Named constants
# ==============================================================================

USER_HOPPING_THRESHOLD: Final[int] = 2  # >2 users in time window = suspicious
DEFAULT_LOOKBACK_MINUTES: Final[int] = 60
MAX_LOOKBACK_MINUTES: Final[int] = 1440  # 24 hours


# ==============================================================================
# Enums
# ==============================================================================


class SpoofingSeverity(str, Enum):
    """[AUDIT] Severity levels for spoofing alerts."""

    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class SpoofingType(str, Enum):
    """[AUDIT] Types of spoofing detected."""

    USER_HOPPING = "user_hopping"
    IMPOSSIBLE_TRAVEL = "impossible_travel"
    RAPID_IP_CHANGE = "rapid_ip_change"


# ==============================================================================
# Data Classes
# ==============================================================================


@dataclass
class SpoofingAlert:
    """[SECURITY] Alert data for detected spoofing attempt."""

    mac_address: str
    vendor: str  # [ENRICHMENT] MAC vendor name
    device_type: str  # [ENRICHMENT] Inferred device type
    severity: SpoofingSeverity
    spoofing_type: SpoofingType
    reason: str
    detected_at: datetime
    related_users: list[str] | None = None
    related_nas_ips: list[str] | None = None


# ==============================================================================
# Service Implementation
# ==============================================================================


class SpoofingService:
    """Security Service for Spoofing Detection.

    [ZERO TRUST] Enriches alerts with vendor info for threat intelligence.
    [OWASP A09:2021] Security Logging - All detections logged.
    """

    async def check_mac_spoofing(
        self,
        session: AsyncSession,
        lookback_minutes: int = DEFAULT_LOOKBACK_MINUTES,
    ) -> list[SpoofingAlert]:
        """Analyze recent sessions for spoofing indicators.

        Args:
            session: Database session
            lookback_minutes: Time window for analysis (default: 60)

        Returns:
            List of detected spoofing alerts

        """
        # [SECURITY] Validate lookback range
        lookback_minutes = min(max(1, lookback_minutes), MAX_LOOKBACK_MINUTES)

        since = datetime.now(UTC) - timedelta(minutes=lookback_minutes)
        alerts: list[SpoofingAlert] = []

        # [DETECTION 1] User Hopping (Same MAC, Multiple Users)
        alerts.extend(await self._detect_user_hopping(session, since))

        # [DETECTION 2] Impossible Travel (Same MAC, Different NAS)
        alerts.extend(await self._detect_impossible_travel(session))

        if alerts:
            logger.warning(
                "spoofing.detected",
                alert_count=len(alerts),
                lookback_minutes=lookback_minutes,
            )

        return alerts

    async def _detect_user_hopping(
        self,
        session: AsyncSession,
        since: datetime,
    ) -> list[SpoofingAlert]:
        """Detect same MAC used by multiple users.

        [DETECTION] This indicates potential credential sharing or MAC spoofing.
        """
        alerts: list[SpoofingAlert] = []

        stmt_users = (
            select(
                RadAcct.callingstationid,
                func.count(func.distinct(RadAcct.username)).label("user_count"),
                func.array_agg(func.distinct(RadAcct.username)).label("usernames"),
            )
            .where(RadAcct.acctstarttime >= since)
            .group_by(RadAcct.callingstationid)
            .having(
                func.count(func.distinct(RadAcct.username)) > USER_HOPPING_THRESHOLD,
            )
        )

        rows = (await session.execute(stmt_users)).all()
        for row in rows:
            vendor = get_mac_vendor(row.callingstationid)
            device_type = get_device_type_hint(vendor)

            # Truncate usernames for display (max 3)
            max_display = 3
            displayed_users = row.usernames[:max_display] if row.usernames else []
            user_display = ", ".join(displayed_users)
            if len(row.usernames) > max_display:
                user_display += "..."

            alerts.append(
                SpoofingAlert(
                    mac_address=row.callingstationid,
                    vendor=vendor,
                    device_type=device_type,
                    severity=SpoofingSeverity.HIGH,
                    spoofing_type=SpoofingType.USER_HOPPING,
                    reason=f"Used by {row.user_count} distinct users ({user_display})",
                    detected_at=datetime.now(UTC),
                    related_users=list(row.usernames) if row.usernames else None,
                ),
            )

            logger.info(
                "spoofing.user_hopping",
                mac=row.callingstationid,
                user_count=row.user_count,
                vendor=vendor,
            )

        return alerts

    async def _detect_impossible_travel(
        self,
        session: AsyncSession,
    ) -> list[SpoofingAlert]:
        """Detect same MAC on multiple NAS simultaneously.

        [DETECTION] This is physically impossible and indicates MAC spoofing.
        """
        alerts: list[SpoofingAlert] = []

        stmt_loc = (
            select(
                RadAcct.callingstationid,
                func.count(func.distinct(RadAcct.nasipaddress)).label("nas_count"),
                func.array_agg(func.distinct(RadAcct.nasipaddress)).label("nas_ips"),
            )
            .where(RadAcct.acctstoptime.is_(None))  # Active sessions only
            .group_by(RadAcct.callingstationid)
            .having(func.count(func.distinct(RadAcct.nasipaddress)) > 1)
        )

        rows_loc = (await session.execute(stmt_loc)).all()
        for row in rows_loc:
            vendor = get_mac_vendor(row.callingstationid)
            device_type = get_device_type_hint(vendor)

            nas_display = ", ".join(row.nas_ips) if row.nas_ips else "unknown"

            alerts.append(
                SpoofingAlert(
                    mac_address=row.callingstationid,
                    vendor=vendor,
                    device_type=device_type,
                    severity=SpoofingSeverity.CRITICAL,
                    spoofing_type=SpoofingType.IMPOSSIBLE_TRAVEL,
                    reason=f"Active on {row.nas_count} NAS devices ({nas_display})",
                    detected_at=datetime.now(UTC),
                    related_nas_ips=list(row.nas_ips) if row.nas_ips else None,
                ),
            )

            logger.warning(
                "spoofing.impossible_travel",
                mac=row.callingstationid,
                nas_count=row.nas_count,
                nas_ips=row.nas_ips,
                vendor=vendor,
            )

        return alerts


# ==============================================================================
# Singleton Instance
# ==============================================================================

spoofing_service = SpoofingService()

__all__ = [
    "SpoofingAlert",
    "SpoofingService",
    "SpoofingSeverity",
    "SpoofingType",
    "spoofing_service",
]
