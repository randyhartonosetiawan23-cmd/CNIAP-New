"""NAS Health Check Service - Network Device Status Monitoring.

[MONITORING] Ping-based health check for NAS devices.
[AUDIT] Status changes logged.
"""

import asyncio
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING

from pydantic import BaseModel
from sqlmodel import select
from structlog import get_logger

from app.domains.radius.models import Nas

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.nas_health")


# ==============================================================================
# SCHEMAS
# ==============================================================================


class NasHealthStatus(StrEnum):
    """NAS health status."""

    ONLINE = "online"
    OFFLINE = "offline"
    UNKNOWN = "unknown"


class NasHealthResult(BaseModel):
    """Health check result for a single NAS."""

    nas_id: int
    nasname: str
    shortname: str | None
    status: NasHealthStatus
    latency_ms: float | None
    last_check: datetime
    error: str | None = None


class NasHealthSummary(BaseModel):
    """Summary of all NAS health checks."""

    total: int
    online: int
    offline: int
    unknown: int
    results: list[NasHealthResult]
    checked_at: datetime


# ==============================================================================
# SERVICE
# ==============================================================================


class NasHealthService:
    """NAS health monitoring service.

    Uses ICMP ping to check device reachability.
    """

    async def ping_host(
        self,
        host: str,
        timeout: int = 2,
        count: int = 1,
    ) -> tuple[bool, float | str | None]:
        """Ping a host and return status and latency or error."""
        try:
            # Use subprocess for ping (platform-independent)
            # [2026-05-26] Codex
            # CHANGE  : Add -n to ping arguments to bypass reverse DNS resolution.
            # REASON  : Bypasses DNS resolution delays and prevents process/thread scheduling overhead from being reported as network latency.
            # IMPACT  : Accurate NAS ICMP latency tracking.
            # REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
            cmd = ["ping", "-n", "-c", str(count), "-W", str(timeout), host]

            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )

            try:
                stdout, stderr = await asyncio.wait_for(
                    process.communicate(),
                    timeout=timeout + 2,
                )
            except TimeoutError:
                if process.returncode is None:
                    try:
                        process.terminate()
                    except ProcessLookupError:
                        pass
                return False, "Probe Timeout"

            if process.returncode == 0:
                # Parse latency from output
                output = stdout.decode()
                # Look for "time=X.XX ms"
                import re

                match = re.search(r"time[=<](\d+\.?\d*)", output)
                latency = float(match.group(1)) if match else None
                return True, latency

            # Handle errors based on output
            err_msg = stderr.decode().strip() or stdout.decode().strip()
            if "Destination Host Unreachable" in err_msg:
                return False, "Host Unreachable"
            if "Unknown host" in err_msg:
                return False, "DNS Resolution Failed"

            return False, err_msg[:100] or "Connection Failed"

        except FileNotFoundError:
            logger.exception("nas_health.ping.binary_missing", host=host)
            return False, "System Utility Missing (ping)"
        except Exception:
            logger.exception("nas_health.ping.critical_error", host=host)
            return False, "Internal Error (Ping Failed)"

    async def check_nas(self, nas: Nas) -> NasHealthResult:
        """Check health of a single NAS."""
        is_online, result = await self.ping_host(nas.nasname)

        status = NasHealthStatus.ONLINE if is_online else NasHealthStatus.OFFLINE
        latency = result if is_online else None
        error_msg = result if not is_online and isinstance(result, str) else None

        return NasHealthResult(
            nas_id=nas.id,
            nasname=nas.nasname,
            shortname=nas.shortname,
            status=status,
            latency_ms=latency,
            last_check=datetime.now(UTC),
            error=error_msg,
        )

    async def check_all_nas(
        self,
        session: AsyncSession,
        *,
        concurrent_limit: int = 10,
    ) -> NasHealthSummary:
        """Check health of all active NAS devices.

        Args:
            session: Database session
            concurrent_limit: Max concurrent ping operations

        Returns:
            NasHealthSummary with all results

        """
        logger.info("nas_health.check_all.start")

        # Fetch active NAS devices
        stmt = select(Nas).where(Nas.is_deleted.is_(False))
        result = await session.execute(stmt)
        nas_list = list(result.scalars().all())

        if not nas_list:
            return NasHealthSummary(
                total=0,
                online=0,
                offline=0,
                unknown=0,
                results=[],
                checked_at=datetime.now(UTC),
            )

        # Check in batches with concurrency limit
        semaphore = asyncio.Semaphore(concurrent_limit)

        async def check_with_limit(nas: Nas) -> NasHealthResult:
            async with semaphore:
                return await self.check_nas(nas)

        tasks = [check_with_limit(nas) for nas in nas_list]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        # Process results
        health_results: list[NasHealthResult] = []
        online_count = 0
        offline_count = 0
        unknown_count = 0

        for i, res in enumerate(results):
            if isinstance(res, Exception):
                # Handle exceptions
                nas = nas_list[i]
                health_results.append(
                    NasHealthResult(
                        nas_id=nas.id,
                        nasname=nas.nasname,
                        shortname=nas.shortname,
                        status=NasHealthStatus.UNKNOWN,
                        latency_ms=None,
                        last_check=datetime.now(UTC),
                        error=str(res),
                    ),
                )
                unknown_count += 1
            else:
                health_results.append(res)
                if res.status == NasHealthStatus.ONLINE:
                    online_count += 1
                elif res.status == NasHealthStatus.OFFLINE:
                    offline_count += 1
                else:
                    unknown_count += 1

        summary = NasHealthSummary(
            total=len(nas_list),
            online=online_count,
            offline=offline_count,
            unknown=unknown_count,
            results=health_results,
            checked_at=datetime.now(UTC),
        )

        logger.info(
            "nas_health.check_all.complete",
            total=summary.total,
            online=online_count,
            offline=offline_count,
        )

        return summary


# Singleton
nas_health_service = NasHealthService()

NasHealthResult.model_rebuild()
NasHealthSummary.model_rebuild()
