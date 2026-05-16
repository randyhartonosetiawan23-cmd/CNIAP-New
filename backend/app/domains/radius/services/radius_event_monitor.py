"""RADIUS Event Monitor Service.

Watches radacct and radpostauth tables for new events
and broadcasts them via WebSocket.
"""

import asyncio
import contextlib
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from sqlmodel import select
from structlog import get_logger

from app.core.websocket import broadcast_event, notify_session_event
from app.domains.radius.models import RadAcct, RadiusUserMetadata, RadPostAuth

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.radius.monitor")


class RadiusEventMonitor:
    """Monitors RADIUS tables for real-time events."""

    def __init__(self) -> None:
        self._last_auth_id: int = 0
        self._last_acct_id: int = 0
        self._is_initialized = False
        self._is_running = False
        self._monitor_task: asyncio.Task[Any] | None = None

    async def initialize(self, session: AsyncSession) -> None:
        """Initialize markers to avoid processing old logs on startup."""
        if self._is_initialized:
            return

        # Get latest IDs
        stmt_auth = select(RadPostAuth.id).order_by(RadPostAuth.id.desc()).limit(1)
        res_auth = await session.execute(stmt_auth)
        self._last_auth_id = res_auth.scalar() or 0

        stmt_acct = (
            select(RadAcct.radacctid).order_by(RadAcct.radacctid.desc()).limit(1)
        )
        res_acct = await session.execute(stmt_acct)
        self._last_acct_id = res_acct.scalar() or 0

        self._is_initialized = True
        logger.info(
            "radius_monitor.initialized",
            last_auth=self._last_auth_id,
            last_acct=self._last_acct_id,
        )

    async def check_new_events(self, session: AsyncSession) -> None:
        """Poll for new records since last check."""
        if not self._is_initialized:
            await self.initialize(session)

        # 1. Check Auth Logs
        stmt_auth = (
            select(RadPostAuth)
            .where(RadPostAuth.id > self._last_auth_id)
            .order_by(RadPostAuth.id.asc())
        )
        new_auths = (await session.execute(stmt_auth)).scalars().all()

        for auth in new_auths:
            # Fetch metadata for full name
            stmt_meta = select(RadiusUserMetadata).where(
                RadiusUserMetadata.username == auth.username,
            )
            meta = (await session.execute(stmt_meta)).scalar_one_or_none()

            # Broadcast auth event as a system notification/alert
            reply = auth.reply or ""
            is_accept = "Accept" in reply
            severity = "success" if is_accept else "warning"

            await broadcast_event(
                event_type="alert.new",
                data={
                    "alert_id": f"auth_{auth.id}",
                    "severity": severity,
                    "title": f"RADIUS Auth: {auth.username}",
                    "full_name": meta.full_name if meta else None,
                    "message": f"Login {reply} from {auth.callingstationid or 'unknown'}",
                    "source": "radius",
                    "entity": auth.username,
                },
                room="dashboard",
            )
            self._last_auth_id = max(self._last_auth_id, auth.id or 0)

        # 2. Check Accounting
        stmt_acct = (
            select(RadAcct)
            .where(RadAcct.radacctid > self._last_acct_id)
            .order_by(RadAcct.radacctid.asc())
        )
        new_accts = (await session.execute(stmt_acct)).scalars().all()

        for acct in new_accts:
            # Fetch metadata for full name
            stmt_meta = select(RadiusUserMetadata).where(
                RadiusUserMetadata.username == acct.username,
            )
            meta = (await session.execute(stmt_meta)).scalar_one_or_none()

            # Determine action
            action = "update"
            if acct.acctstoptime:
                action = "end"
            elif acct.acctstarttime and (
                datetime.now(UTC) - acct.acctstarttime
            ) < timedelta(minutes=5):
                action = "start"

            await notify_session_event(
                session_id=acct.acctuniqueid or str(acct.radacctid),
                username=acct.username or "unknown",
                full_name=meta.full_name if meta else None,
                action=action,
                nas_ip=acct.nasipaddress,
            )
            self._last_acct_id = max(self._last_acct_id, acct.radacctid or 0)

    async def start(self) -> None:
        """Start the background monitor."""
        if self._is_running:
            return
        self._is_running = True
        self._monitor_task = asyncio.create_task(self._monitor_loop())
        logger.info("radius_monitor.started")

    async def stop(self) -> None:
        """Stop the background monitor."""
        self._is_running = False
        if self._monitor_task:
            self._monitor_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._monitor_task
        logger.info("radius_monitor.stopped")

    async def _monitor_loop(self) -> None:
        """Polling loop for new RADIUS events."""
        from app.core.db import get_async_session

        while self._is_running:
            try:
                async with get_async_session() as session:
                    await self.check_new_events(session)
                    await session.commit()
            except Exception:
                logger.exception("radius_monitor.loop_error")

            await asyncio.sleep(2)  # Poll every 2 seconds


radius_event_monitor = RadiusEventMonitor()
