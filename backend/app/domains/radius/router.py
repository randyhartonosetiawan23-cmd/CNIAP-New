"""RADIUS Endpoints - CNIAP v0.9
Purpose: NAS management, user CRUD, session control, CoA

Security Standards:
- OWASP ASVS V4 (Access Control)
- Zero Trust: Verify every request
- RFC 3576/5176: CoA support
"""

# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Normalize legacy exception syntax in NAS telemetry coercion paths.
# REASON  : Unparenthesized multiple-exception syntax prevents Python 3.13
#           tooling from parsing the router module.
# IMPACT  : Router importability and NAS page telemetry fallback behavior.
# REF     : NAS-ROUTER-PYTHON-COMPAT-2026-09-04

import io
import json
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any, Literal

import structlog
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import Response
from pydantic import BaseModel, SecretStr
from sqlalchemy import case, func, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import distinct, select

from app.api import deps
from app.core.config import settings
from app.core.responses import StandardJSONResponse
from app.domains.identity.models.auth_types_model import Permission

# [2026-07-03] OpenCode
# CHANGE  : Added NAS Outage Audit & SLA imports.
# REASON  : Phase 1 API endpoints for outage/SLA/service management.
# REF     : Phase 1 — NAS Outage Audit & SLA
from app.domains.observability.schemas.nas_outage_schema import (
    NasOutageAcknowledgeRequest,
    NasOutageAnnotateRequest,
    NasOutageAnnotationRead,
    NasOutageIncidentListResponse,
    NasOutageIncidentRead,
    NasOutageOpenResponse,
    NasOutageOverrideRequest,
    NasOutageResolveRequest,
    NasOutageServiceImpactRead,
    NasServiceStatusResponse,
    NasSlaResponse,
    NasSlaSummaryResponse,
    ServiceCatalogCreate,
    ServiceCatalogRead,
    ServiceCatalogUpdate,
    ServiceNasDependencyCreate,
    ServiceNasDependencyRead,
)
from app.domains.observability.schemas.nas_outage_schema import (
    PaginationMeta as ObservabilityPaginationMeta,
)
from app.domains.observability.services.audit_service import audit_service
from app.domains.observability.services.nas_outage_service import (
    SlaCalculator,
    nas_outage_service,
)

# [2026-05-03] Antigravity
# CHANGE  : Restored missing 'from app.domains.radius.models import (' line
# REASON  : Import was lost causing IndentationError crash on backend startup
# IMPACT  : All radius router endpoints (entire RADIUS domain offline without this fix)
# REF     : NAS-EXPORT-404-FIX
from app.domains.radius.models import (
    CoAAudit,
    Nas,
    RadAcct,
    RadCheck,
    RadiusProfile,
    RadiusUserMetadata,
    RadUserGroup,
)
from app.domains.radius.schemas.admin_accounting import AdminAccountingRequest
from app.domains.radius.schemas.nas import (
    NasCreate,
    NasFlowSummary,
    NasInventoryMeta,
    NasInventoryPage,
    NasRead,
    NasTelemetryChannel,
    NasTelemetryChannels,
    NasUpdate,
)

# [2026-07-05] Antigravity
# CHANGE  : Alias PaginationMeta from radius_logs to RadiusPaginationMeta to avoid import shadowing.
# REASON  : The subsequent import from nas_outage_schema shadows PaginationMeta, causing validation errors.
# IMPACT  : Radius accounting/auth log endpoints and outage incident listing.
# REF     : PAGINATION-META-SHADOWING-FIX
from app.domains.radius.schemas.radius_logs import (
    PaginationMeta as RadiusPaginationMeta,
)
from app.domains.radius.schemas.radius_logs import (
    RadiusAccountingListResponse,
    RadiusAuthLogListResponse,
)
from app.domains.radius.schemas.radius_profile import (
    RadiusProfileCreate,
    RadiusProfileRead,
    RadiusProfileUpdate,
)
from app.domains.radius.schemas.radius_qos import (
    RadiusBandwidthProfileCreate,
    RadiusBandwidthProfileRead,
    RadiusBandwidthProfileUpdate,
)
from app.domains.radius.schemas.radius_user import (
    RadiusUserBulkCreate,
    RadiusUserCreate,
    RadiusUserRead,
    RadiusUserUpdate,
)
from app.domains.radius.services.device_intelligence_service import (
    device_intelligence_service,
)
from app.domains.radius.services.import_service import ImportResult
from app.domains.radius.services.nas_freshness_policy import get_freshness_policy
from app.domains.radius.services.nas_import_service import NasImportResult
from app.domains.radius.services.nas_service import nas_service

# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Import the RadiusCoAService singleton used by RADIUS session control routes.
# REASON      : The router referenced radius_coa_service without binding the symbol, leaving CoA disconnect and bandwidth paths vulnerable to runtime NameError failures.
# RISK        : Restoring the binding activates existing CoA dispatch paths that cross the FastAPI-to-Go contract.
# MITIGATION  : Revert this import if startup compatibility regresses; CoA callers remain guarded by existing RBAC and audit checks.
# TESTING     : Existing router/integration CoA tests plus backend import/type checks.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-0155
# ============================================================
from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.domains.radius.services.radius_profile_service import profile_service
from app.domains.radius.services.radius_qos_service import qos_service
from app.domains.radius.services.radius_service import UsageGranularity, radius_service
from app.tasks.nas_outage_tasks import run_single_cycle as run_outage_detection_cycle

logger = structlog.get_logger(__name__)

router = APIRouter()
unprotected_router = APIRouter()


# =============================================================================
# SCHEMAS
# =============================================================================


class SessionDisconnectRequest(BaseModel):
    """Request to disconnect a session."""

    nas_ip: str
    nas_secret: SecretStr | None = None
    username: str | None = None
    session_id: str | None = None


class ChangeBandwidthRequest(BaseModel):
    """Request to change active session bandwidth (CoA)."""

    username: str
    nas_ip: str
    max_down_kbps: int
    max_up_kbps: int
    nas_secret: SecretStr | None = None
    vendor: str = "mikrotik"


class ActiveSession(BaseModel):
    """Active RADIUS session info."""

    username: str
    nas_ip_address: str | None
    framed_ip_address: str | None
    acct_session_id: str | None
    acct_start_time: datetime | None
    acct_input_octets: int
    acct_output_octets: int
    duration_seconds: int | None
    mac_address: str | None = None
    vendor: str | None = None
    hostname: str | None = None
    os: str | None = None
    device_type: str | None = None


class UsageSummary(BaseModel):
    """User usage summary."""

    username: str
    full_name: str | None = None
    total_bytes_in: int
    total_bytes_out: int
    total_sessions: int
    total_duration_seconds: int


# =============================================================================
# NAS ENDPOINTS
# =============================================================================


@router.get(
    "/nas/health",
    summary="Check All NAS Health",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
@router.get(
    "/nas/health/",
    include_in_schema=False,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def check_all_nas_health(
    session: deps.SessionDep,
) -> StandardJSONResponse:
    """Check health status of all NAS devices.

    Uses ICMP ping to verify device reachability.
    """
    from app.domains.radius.services.nas_health_service import nas_health_service

    summary = await nas_health_service.check_all_nas(session)
    return StandardJSONResponse(content=summary.model_dump())


@router.get(
    "/nas/{nas_ip}/dns-forensics",
    summary="Get NAS DNS Forensics",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_dns_forensics(
    nas_ip: str,
    session: deps.SessionDep,
    granularity: Literal["1h", "1d", "1w", "1m", "1y"] = "1d",
) -> StandardJSONResponse:
    """Get top 20 grouped domains and raw logs for a specific NAS.

    [2026-05-12] Antigravity
    CHANGE  : Refactored to use direct NAS attribution via nas_ip column
    REASON  : Eliminate telemetry gap; provide accurate forensics even for non-RADIUS clients
    IMPACT  : NAS Operational Diagnostics, RADIUS L7 Forensics
    REF     : NAS-DNS-FORENSICS-HYBRID-QUERY
    """
    from sqlalchemy import text as sa_text

    now = datetime.now(UTC)
    time_deltas = {
        "1h": timedelta(hours=1),
        "1d": timedelta(days=1),
        "1w": timedelta(weeks=1),
        "1m": timedelta(days=30),
        "1y": timedelta(days=365),
    }
    cutoff = now - time_deltas[granularity]

    # 1. Get client identity mapping for enrichment
    radacct_stmt = sa_text("""
        SELECT DISTINCT ON (framedipaddress)
            framedipaddress, username
        FROM radacct
        WHERE nasipaddress = :nas_ip AND acctstarttime >= :cutoff
        ORDER BY framedipaddress, acctstarttime DESC
    """)
    rad_result = await session.execute(
        radacct_stmt,
        {"nas_ip": nas_ip, "cutoff": cutoff},
    )
    client_map = {str(r.framedipaddress): r.username for r in rad_result.fetchall()}

    # 2. Query Grouped DNS (Hybrid: Aggregate + Latest Raw Logs)
    agg_stmt = sa_text("""
        SELECT
            get_base_domain(domain) as base_domain,
            SUM(hits) as total_hits,
            MAX(last_access) as last_access
        FROM (
            SELECT domain, hits, last_access
            FROM traffic_dns_client_hourly
            WHERE nas_ip = :nas_ip AND hour >= :cutoff

            UNION ALL

            SELECT domain, 1 as hits, timestamp as last_access
            FROM traffic_dns_logs
            WHERE nas_ip = :nas_ip AND timestamp >= NOW() - INTERVAL '90 minutes'
              AND timestamp >= :cutoff
        ) combined
        GROUP BY 1
        ORDER BY total_hits DESC
        LIMIT 20
    """)

    # 3. Query Detailed Forensic Logs
    log_stmt = sa_text("""
        SELECT timestamp, client_ip, domain, query_type
        FROM traffic_dns_logs
        WHERE nas_ip = :nas_ip AND timestamp >= :cutoff
        ORDER BY timestamp DESC
        LIMIT 100
    """)

    agg_result = await session.execute(agg_stmt, {"nas_ip": nas_ip, "cutoff": cutoff})
    log_result = await session.execute(log_stmt, {"nas_ip": nas_ip, "cutoff": cutoff})

    top_domains = []
    for row in agg_result.fetchall():
        top_domains.append(
            {
                "domain": row.base_domain,
                "hits": int(row.total_hits),
                "last_access": row.last_access.isoformat() if row.last_access else None,
            },
        )

    recent_logs = []
    for row in log_result.fetchall():
        recent_logs.append(
            {
                "timestamp": row.timestamp.isoformat(),
                "client_ip": row.client_ip,
                "username": client_map.get(row.client_ip, "Anonymous"),
                "domain": row.domain,
                "query_type": row.query_type,
            },
        )

    return StandardJSONResponse(
        content={
            "top_domains": top_domains,
            "recent_logs": recent_logs,
        },
    )


@router.get(
    "/nas/telemetry/summary",
    summary="Get Aggregated NAS Telemetry Summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_telemetry_summary(
    session: deps.SessionDep,
) -> StandardJSONResponse:
    """Retrieve aggregated real-time metrics across all monitored NAS devices.

    Includes 5-second caching in Redis to prevent high-frequency thrasher under load.

    [2026-05-18] engineer@sistem.id
    CHANGE  : Added real-time telemetry summary endpoint.
    REASON  : Eliminate client-side reduce bottleneck and default API limit inaccuracies.
    IMPACT  : nas router, frontend dashboard cards
    REF     : none
    """
    from app.core.cache import cache

    cache_key = "radius:nas:telemetry:summary"
    try:
        if cache.redis:
            cached_data = await cache.get(cache_key)
            if cached_data:
                return StandardJSONResponse(content=cached_data)
    except Exception as e:
        logger.exception("nas.telemetry_summary.cache_read_failed", error=str(e))

    summary_dict = await nas_service.get_nas_telemetry_summary(session)

    try:
        if cache.redis:
            await cache.set(cache_key, summary_dict, ttl=5)
    except Exception as e:
        logger.exception("nas.telemetry_summary.cache_write_failed", error=str(e))

    return StandardJSONResponse(content=summary_dict)


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Align source documentation with the existing header-only NAS lookup contract.
# REASON      : Stale dual-accept comments and metrics contradicted runtime rejection of query credentials.
# RISK        : Unmigrated legacy callers continue to receive 403; runtime behavior is unchanged.
# MITIGATION  : Constant-time header authentication remains; rollback only restores documentation, not query auth.
# TESTING     : Header success and query-token rejection regression coverage.
# APPROVAL    : Pending security review; no deployment authorized.
# REF         : NAS-LOOKUP-HEADER-AUTH-2026-09-21
# ============================================================
@unprotected_router.get("/nas-lookup")
async def lookup_nas_client(
    request: Request,
    ip: str,
    session: deps.SessionDep,
) -> Response:
    """[2026-05-19] Secure internal lookup for dynamic RADIUS clients."""
    from app.core.config import settings

    expected_token = settings.RADIUS_SECRET.get_secret_value()

    # [2026-08-22] ADR-0004 Fase 7: header-only auth.
    # Verified: dynamic-clients reads secrets via SQL directly;
    # rest_nas module and this endpoint have zero active callers.
    provided_token = request.headers.get("x-radius-lookup-token")

    # Constant-time comparison to prevent timing attacks
    import secrets

    if not provided_token or not secrets.compare_digest(
        provided_token,
        expected_token,
    ):
        logger.warning(
            "nas.client_lookup.unauthorized",
            ip=ip,
        )
        return Response("Forbidden", status_code=403, media_type="text/plain")

    nas = await nas_service.get_by_ip(session, ip=ip)
    if not nas or not nas.is_enabled or getattr(nas, "is_deleted", False):
        return Response("Client not found", status_code=404, media_type="text/plain")

    secret_value = (
        nas.secret.get_secret_value()
        if hasattr(nas.secret, "get_secret_value")
        else str(nas.secret)
    )
    return Response(content=secret_value, media_type="text/plain")


@router.get(
    "/nas",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_nas_list(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> StandardJSONResponse:
    """Retrieve NAS devices."""
    devices, total = await nas_service.get_multi_with_total(
        session,
        skip=skip,
        limit=limit,
    )

    # [DIAGNOSTIC] Log every device status
    for d in devices:
        logger.debug(
            "nas.list.check",
            id=d.id,
            nasname=d.nasname,
            is_deleted=getattr(d, "is_deleted", "MISSING"),
        )

    # Aggressive filter
    filtered = [d for d in devices if getattr(d, "is_deleted", False) is False]

    logger.debug(
        "nas.list.filtered",
        count_before=len(devices),
        count_after=len(filtered),
        total_reported=total,
    )

    nas_list = [NasRead.model_validate(d) for d in filtered]
    return StandardJSONResponse(
        content=[n.model_dump(mode="json", by_alias=True) for n in nas_list],
    )


# [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add numeric coercion helpers for the /nas/page Redis telemetry overlay.
# REASON  : Redis hashes store values as strings and setattr() on Pydantic models skips
#           validation, so raw strings reached the JSON contract (e.g. the "00300" KPI).
# IMPACT  : /radius/nas/page telemetry field types; DB fallback preserved on failure.
# REF     : NAS-PAGE-NUMERIC-BOUNDARY-2026-08-23
def _coerce_metric_int(raw: Any, fallback: Any) -> Any:
    if raw is None:
        return fallback
    try:
        return int(raw)
    except TypeError, ValueError:
        return fallback


def _coerce_metric_float(raw: Any, fallback: Any) -> Any:
    if raw is None:
        return fallback
    try:
        return float(raw)
    except TypeError, ValueError:
        return fallback


# [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Gate device_status metric fallbacks behind a freshness window.
# REASON  : The legacy Zabbix writer froze metrics while stamping last_seen, so frozen
#           values were served as current telemetry (fake fallbacks on /nas/page).
# IMPACT  : /nas/page cpu/temp/memory/uptime/sessions DB fallbacks; returns None when the
#           device_status row is stale so the UI renders an honest empty state instead.
# REF     : NAS-SNMP-TRUTHFULNESS-AUDIT-2026-08-23
_DB_FALLBACK_STALE_AFTER_SECONDS = 600


def _db_metric_fallback(raw: Any, last_seen: Any) -> Any:
    if raw is None:
        return None
    parsed = nas_service._parse_telemetry_datetime(last_seen)
    if parsed is None:
        return None
    age_seconds = (datetime.now(UTC) - parsed).total_seconds()
    if age_seconds > _DB_FALLBACK_STALE_AFTER_SECONDS:
        return None
    return raw


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Reuse the centralized freshness policy for /nas/page channel states.
# REASON      : The inventory endpoint converted activity flags directly to healthy/
#               inactive, so stale Redis samples were presented as current telemetry.
# RISK        : NAS inventory health badges and aggregate freshness can change for
#               samples older than their channel-specific observation window.
# MITIGATION  : Revert this helper and its call sites to restore the prior projection;
#               no database or persisted telemetry data is modified.
# TESTING     : Age-boundary regression tests and focused /nas/page contract tests.
# APPROVAL    : Pending backend review.
# REF         : NAS-PAGE-FRESHNESS-CONSISTENCY-2026-08-28
# ============================================================
def _build_page_telemetry_channel(
    *,
    active: bool | None,
    observed_at: Any,
    channel: str,
    source: str,
    missing_reason: str,
    inactive_reason: str,
    stale_after: timedelta | None = None,
    disabled: bool = False,
) -> NasTelemetryChannel:
    """Build one inventory channel using the same age semantics as NAS detail."""
    if stale_after is None:
        threshold = get_freshness_policy().get_threshold(channel)
        if threshold is None:
            raise ValueError(
                f"No freshness threshold configured for channel: {channel}",
            )
        stale_after = threshold.stale_after

    parsed_observed_at = nas_service._parse_telemetry_datetime(observed_at)
    if active is None:
        channel_data = nas_service._sample_channel(
            parsed_observed_at,
            source=source,
            stale_after=stale_after,
            missing_reason=missing_reason,
            disabled=disabled,
        )
    else:
        channel_data = nas_service._activity_channel(
            active,
            parsed_observed_at,
            source=source,
            stale_after=stale_after,
            missing_reason=missing_reason,
            inactive_reason=inactive_reason,
            disabled=disabled,
        )
    return NasTelemetryChannel.model_validate(channel_data)


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Query latest flow and DNS observation timestamps for NAS page fallback freshness.
# REASON      : Boolean presence flags could not be parsed by the shared age policy, so recent DB-backed samples appeared inactive.
# RISK        : Incorrect grouping or cutoff handling could understate channel freshness.
# MITIGATION  : Keep bounded indexed cutoffs, return empty maps on each independent probe failure, and preserve Redis precedence.
# TESTING     : Added a regression test for timestamp-preserving queries and existing NAS page freshness tests remain required.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-0155
# ============================================================
async def _load_recent_page_channel_observations(
    session: AsyncSession,
    *,
    nas_names: list[str],
    nas_ids: list[int],
    reference_time: datetime | None = None,
) -> tuple[dict[str, datetime], dict[int, datetime]]:
    """Load bounded latest observations without promoting presence to freshness."""
    observed_at = reference_time or datetime.now(UTC)
    dns_seen: dict[str, datetime] = {}
    flow_seen: dict[int, datetime] = {}

    if nas_names:
        try:
            dns_result = await session.execute(
                text("""
                SELECT nas_ip, MAX(timestamp) AS observed_at
                FROM traffic_dns_logs
                WHERE nas_ip = ANY(:nas_names)
                  AND timestamp >= :cutoff
                GROUP BY nas_ip
                """),
                {
                    "nas_names": nas_names,
                    "cutoff": observed_at - timedelta(hours=2),
                },
            )
            for row in dns_result.all():
                parsed = nas_service._parse_telemetry_datetime(row[1])
                if row[0] is not None and parsed is not None:
                    dns_seen[str(row[0])] = parsed
        except Exception as exc:
            logger.debug(
                "radius.nas.telemetry_probe_failed",
                channel="dns",
                error=str(exc),
            )

    if nas_ids:
        try:
            flow_result = await session.execute(
                text("""
                SELECT device_id, MAX(time) AS observed_at
                FROM flow_stats_1min
                WHERE device_id = ANY(:nas_ids)
                  AND time >= :cutoff
                GROUP BY device_id
                """),
                {
                    "nas_ids": nas_ids,
                    "cutoff": observed_at - timedelta(minutes=15),
                },
            )
            for row in flow_result.all():
                parsed = nas_service._parse_telemetry_datetime(row[1])
                if row[0] is not None and parsed is not None:
                    flow_seen[int(row[0])] = parsed
        except Exception as exc:
            logger.debug(
                "radius.nas.telemetry_probe_failed",
                channel="flow",
                error=str(exc),
            )

    return dns_seen, flow_seen


@router.get(
    "/nas/page",
    summary="NAS Inventory (Cursor-based Pagination)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_nas_page(
    session: deps.SessionDep,
    cursor: Annotated[
        str | None,
        Query(
            description="Opaque keyset cursor from meta.next_cursor (legacy int id accepted for id-sort)",
        ),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=100, description="Page size (1-100)")] = 50,
    query: Annotated[str | None, Query(description="Search by name or IP")] = None,
    sort: Annotated[
        str,
        Query(description="Sort field: id, nasname, shortname, vendor"),
    ] = "id",
    direction: Annotated[
        str,
        Query(pattern="^(asc|desc)$", description="Sort direction: asc or desc"),
    ] = "asc",
    site_id: Annotated[int | None, Query(description="Filter by site id")] = None,
    rack_id: Annotated[int | None, Query(description="Filter by rack id")] = None,
    is_enabled: Annotated[
        bool | None,
        Query(description="Filter by RADIUS client activation flag"),
    ] = None,
    is_monitored: Annotated[
        bool | None,
        Query(description="Filter by monitoring posture flag"),
    ] = None,
    capability: Annotated[
        str | None,
        Query(
            pattern="^(icmp|snmp|flow|dns|radius)$",
            description="Require telemetry capability in extra_data.capabilities",
        ),
    ] = None,
    device_role: Annotated[
        str | None,
        Query(
            pattern="^(core_nas|access_point|switch)$",
            description="Filter by extra_data.device_role",
        ),
    ] = None,
) -> NasInventoryPage:
    """Cursor-based NAS inventory endpoint.

    Uses composite keyset pagination (sort_key, id) for efficient traversal of
    large datasets in any supported sort/direction. Replaces the legacy /nas
    endpoint which loads all NAS into memory.

    Performance:
    - O(log n) per page regardless of total NAS count
    - No OFFSET scan — uses index seek via keyset
    - Bounded query: max 100 items per page

    Cursor contract:
    - Sorting by ``id`` keeps the legacy integer cursor for backward compatibility.
    - Any other sort emits an opaque base64url token encoding (key_value, id);
      clients must return it verbatim. Malformed cursors yield 422.
    """
    import base64
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import and_, func, or_

    from app.domains.observability.models.monitoring_model import DeviceStatus
    from app.domains.radius.models import Nas
    from app.domains.topology.models.topology import Rack, Site

    now = datetime.now(UTC).isoformat()

    # Build base query: non-deleted NAS
    base_filter = [Nas.is_deleted.is_(False)]

    # [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Add server-side inventory filters applied in SQL before keyset LIMIT.
    # REASON  : The client filtered only the loaded page, so results and KPIs
    #           missed the rest of the inventory; filters must constrain the
    #           keyset query itself to stay correct with pagination.
    # IMPACT  : /nas/page contract (additive query params) and inventory consumers.
    # REF     : NAS-PAGE-SERVER-FILTERS-2026-08-21
    if site_id is not None:
        base_filter.append(Nas.site_id == site_id)
    if rack_id is not None:
        base_filter.append(Nas.rack_id == rack_id)
    if is_enabled is not None:
        base_filter.append(Nas.is_enabled.is_(is_enabled))
    if is_monitored is not None:
        base_filter.append(Nas.is_monitored.is_(is_monitored))
    if capability is not None:
        base_filter.append(
            Nas.extra_data["capabilities"].astext.like(f'%"{capability}"%'),
        )
    if device_role is not None:
        base_filter.append(
            Nas.extra_data["device_role"].astext == device_role,
        )

    # ============================================================
    # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Replace the ID-only keyset predicate with a composite
    #               (sort_key, id) cursor and validate sort/direction inputs.
    # REASON      : The endpoint ordered by any column but paginated with
    #               Nas.id > cursor, so descending and non-ID sorts skipped or
    #               duplicated rows at page boundaries (proven by regression
    #               tests in tests/domains/radius/routers/test_nas_page.py).
    # RISK        : Cursor wire format changes for non-ID sorts (opaque token);
    #               id-sort keeps the legacy integer cursor, which is the only
    #               path the active frontend uses today.
    # MITIGATION  : Additive opaque tokens; legacy int cursors still accepted
    #               for id-sort; malformed cursors return typed 422; rollback =
    #               revert this hunk (no schema/data impact).
    # TESTING     : Keyset traversal contract suite (asc/desc, ties, meta),
    #               plus existing limit/auth/bounds tests.
    # APPROVAL    : Pending backend review.
    # REF         : NAS-PAGE-COMPOSITE-CURSOR-2026-08-21
    # ============================================================
    sortable_columns = {
        "id": Nas.id,
        "nasname": Nas.nasname,
        "shortname": Nas.shortname,
        "vendor": Nas.vendor,
    }
    if sort not in sortable_columns:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported sort field: {sort}. Supported: {sorted(sortable_columns)}",
        )
    descending = direction == "desc"

    sort_field = sort
    raw_sort_column = sortable_columns[sort_field]
    # Nullable text columns need a coalesced key so NULL rows cannot be
    # silently skipped by keyset comparisons (NULL > x is never true).
    uses_coalesce = sort_field in {"shortname", "vendor"}
    key_col = func.coalesce(raw_sort_column, "") if uses_coalesce else raw_sort_column

    def _encode_cursor(key_value: object, last_id: int) -> int | str:
        """Emit the legacy int cursor for id-sort, opaque token otherwise."""
        if sort_field == "id":
            return int(last_id)
        raw = f"{key_value}\t{int(last_id)}".encode()
        return base64.urlsafe_b64encode(raw).decode().rstrip("=")

    def _decode_cursor(raw_cursor: str) -> tuple[object, int]:
        """Parse a cursor into (key_value, last_id); id-sort yields (id, id)."""
        if sort_field == "id":
            try:
                last_id = int(raw_cursor)
            except ValueError as exc:
                raise HTTPException(
                    status_code=422,
                    detail="Invalid pagination cursor",
                ) from exc
            return last_id, last_id
        padded = raw_cursor + "=" * (-len(raw_cursor) % 4)
        try:
            decoded = base64.urlsafe_b64decode(padded.encode()).decode()
            key_value, _, id_part = decoded.rpartition("\t")
            return key_value, int(id_part)
        except (ValueError, UnicodeDecodeError) as exc:
            raise HTTPException(
                status_code=422,
                detail="Invalid pagination cursor",
            ) from exc

    # Composite keyset predicate: (key, id) strictly after the last emitted row.
    if cursor:
        cursor_key, cursor_id = _decode_cursor(cursor)
        if descending:
            page_predicate = or_(
                key_col < cursor_key,
                and_(key_col == cursor_key, Nas.id < cursor_id),
            )
        else:
            page_predicate = or_(
                key_col > cursor_key,
                and_(key_col == cursor_key, Nas.id > cursor_id),
            )
        base_filter.append(page_predicate)

    # Search filter
    if isinstance(query, str) and query.strip():
        search = f"%{query.strip()}%"
        base_filter.append(
            or_(
                Nas.nasname.ilike(search),
                Nas.shortname.ilike(search),
            ),
        )

    # Deterministic ordering: (sort_key dir, id dir)
    order_cols = [
        key_col.desc() if descending else key_col.asc(),
        Nas.id.desc() if descending else Nas.id.asc(),
    ]

    # Count total (only on the first page — when no cursor was supplied)
    total = 0
    if not cursor:
        stmt_count = select(func.count(Nas.id)).where(and_(*base_filter))
        result_count = await session.execute(stmt_count)
        total = result_count.scalar_one()

    limit_val = limit if isinstance(limit, int) else 50

    # Fetch page + 1 to detect has_more
    stmt = (
        select(
            Nas,
            DeviceStatus.is_online,
            DeviceStatus.is_snmp_active,
            DeviceStatus.is_radius_active,
            DeviceStatus.last_radius_seen,
            DeviceStatus.cpu_percent,
            DeviceStatus.cpu_temperature,
            DeviceStatus.memory_percent,
            DeviceStatus.uptime_seconds,
            DeviceStatus.active_clients.label("active_sessions"),
            DeviceStatus.traffic_in_bps,
            DeviceStatus.traffic_out_bps,
            DeviceStatus.latency_ms,
            DeviceStatus.packet_loss,
            DeviceStatus.availability_pct,
            DeviceStatus.last_seen.label("last_seen"),
            DeviceStatus.mac_address,
            Site.name.label("site_name"),
            Rack.name.label("rack_name"),
        )
        .outerjoin(DeviceStatus, Nas.id == DeviceStatus.nas_id)
        .outerjoin(Site, Nas.site_id == Site.id)
        .outerjoin(Rack, Nas.rack_id == Rack.id)
        .where(and_(*base_filter))
        .order_by(*order_cols)
        .limit(limit_val + 1)  # Fetch one extra to detect has_more
    )

    result = await session.execute(stmt)
    rows = result.all()

    has_more = len(rows) > limit_val
    items = rows[:limit_val]  # Trim to requested page size

    # [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Overlay Redis DB0 live telemetry states (traffic, interfaces, cpu, ping, telemetry_channels) in /nas/page keyset pagination.
    # REASON  : /nas/page previously bypassed Redis channel loader and returned static/stale PostgreSQL device_status rows, freezing traffic metrics and omitting interface arrays in frontend.
    # IMPACT  : /radius/nas/page response freshness, live traffic throughput, WAN interface aggregation, and real-time dashboard accuracy.
    # REF     : NAS-PAGE-REDIS-LIVE-OVERLAY-2026-08-21
    nas_ids_list = [int(row[0].id) for row in items if row[0].id is not None]
    state_by_id: dict[int, dict[str, Any]] = {}

    if nas_ids_list:
        try:
            state_by_id = await nas_service._load_snmp_states(nas_ids_list)
        except Exception:
            state_by_id = {}

    nas_names_list = [row[0].nasname for row in items]
    dns_seen, flow_seen = await _load_recent_page_channel_observations(
        session,
        nas_names=nas_names_list,
        nas_ids=nas_ids_list,
    )

    # Build NasRead list with Redis live telemetry overlay
    nas_list = []
    for row in items:
        nas_obj = row[0]
        nas_read = NasRead.model_validate(nas_obj)
        nas_id = int(nas_obj.id)
        tel = state_by_id.get(nas_id, {})

        # Latency resolution (prefer live ICMP latency from Redis)
        latency_val = tel.get("icmp_latency_ms")
        if latency_val is None:
            latency_val = tel.get("latency_ms", row[12])
        if latency_val is not None:
            try:
                latency_val = float(latency_val)
            except ValueError, TypeError:
                latency_val = row[12]

        has_ping = latency_val is not None and latency_val > 0
        is_online_val = bool(tel.get("is_online", row[1]) or has_ping)
        is_snmp_val = bool(
            tel.get("is_snmp_active", row[2] if row[2] is not None else False),
        )
        is_rad_val = bool(
            tel.get("is_radius_active", row[3] if row[3] is not None else False),
        )
        last_radius_seen_val = tel.get("radius_last_seen", row[4])
        last_seen_val = tel.get("last_seen", row[15])

        snmp_channel = _build_page_telemetry_channel(
            active=is_snmp_val,
            observed_at=last_seen_val,
            channel="snmp",
            source="rust_snmp",
            missing_reason="no_snmp_sample",
            inactive_reason="snmp_poll_inactive",
            disabled=not bool(nas_obj.is_enabled),
        )
        if tel.get("reason") and snmp_channel.state != "healthy":
            snmp_channel = snmp_channel.model_copy(update={"reason": tel["reason"]})
        elif snmp_channel.reason is None:
            snmp_channel = snmp_channel.model_copy(
                update={"reason": "snmp_ok" if is_snmp_val else "no_snmp_sample"},
            )

        icmp_last_seen_val = tel.get("icmp_last_seen")
        icmp_channel = _build_page_telemetry_channel(
            active=is_online_val,
            observed_at=icmp_last_seen_val,
            channel="icmp",
            source="rust_icmp",
            missing_reason="no_icmp_sample",
            inactive_reason="icmp_unreachable",
            disabled=not bool(nas_obj.is_enabled),
        )
        if icmp_channel.reason is None:
            icmp_channel = icmp_channel.model_copy(
                update={"reason": "ping_ok" if is_online_val else "no_icmp_response"},
            )

        radius_channel = _build_page_telemetry_channel(
            active=is_rad_val,
            observed_at=last_radius_seen_val,
            channel="radius",
            source="freeradius",
            missing_reason="no_radius_sample",
            inactive_reason="radius_inactive",
            disabled=not bool(nas_obj.is_enabled),
        )
        if radius_channel.reason is None:
            radius_channel = radius_channel.model_copy(
                update={
                    "reason": "radius_active" if is_rad_val else "no_radius_sample",
                },
            )

        # Traffic resolution (live Redis flow/SNMP)
        traffic_in = tel.get("traffic_in_bps")
        if traffic_in is None:
            traffic_in = row[10] or 0
        else:
            try:
                traffic_in = int(traffic_in)
            except ValueError, TypeError:
                traffic_in = row[10] or 0

        traffic_out = tel.get("traffic_out_bps")
        if traffic_out is None:
            traffic_out = row[11] or 0
        else:
            try:
                traffic_out = int(traffic_out)
            except ValueError, TypeError:
                traffic_out = row[11] or 0

        # [DATE: 2026-08-23] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Coerce Redis overlay metrics and gate DB fallbacks behind freshness.
        # REASON  : setattr() bypasses Pydantic validation; raw hash strings leaked into JSON.
        #           Frozen device_status rows additionally masqueraded as live metrics.
        # IMPACT  : /nas/page telemetry types and honesty; live Redis values always win.
        # REF     : NAS-PAGE-NUMERIC-BOUNDARY-2026-08-23, NAS-SNMP-TRUTHFULNESS-AUDIT-2026-08-23
        cpu_percent = _coerce_metric_float(
            tel.get("cpu_percent"),
            _db_metric_fallback(row[5], row[15]),
        )
        cpu_temp = _coerce_metric_float(
            tel.get("cpu_temperature"),
            _db_metric_fallback(row[6], row[15]),
        )
        memory_fallback = _db_metric_fallback(row[7], row[15])
        mem_percent = _coerce_metric_float(
            tel.get("memory_percent"),
            None if "memory_percent" in tel else memory_fallback,
        )
        storage_metric_reason = tel.get("storage_metric_reason")
        storage_percent = _coerce_metric_float(tel.get("storage_percent"), None)
        if storage_percent is not None and not 0.0 <= storage_percent <= 100.0:
            storage_percent = None
            storage_metric_reason = storage_metric_reason or "invalid_storage_percent"
        storage_size_bytes = _coerce_metric_int(
            tel.get("storage_size_bytes"),
            None,
        )
        if storage_size_bytes is not None and storage_size_bytes < 0:
            storage_size_bytes = None
            storage_metric_reason = (
                storage_metric_reason or "invalid_storage_size_bytes"
            )
        uptime_sec = _coerce_metric_int(
            tel.get("uptime_seconds"),
            _db_metric_fallback(row[8], row[15]),
        )
        active_sess = _coerce_metric_int(
            tel.get("active_sessions"),
            _db_metric_fallback(row[9] or 0, row[15]) or 0,
        )
        interfaces_list = tel.get("interfaces", [])

        flow_channel = _build_page_telemetry_channel(
            active=None,
            observed_at=tel.get("flow_last_seen") or flow_seen.get(nas_id),
            channel="flow",
            source="rust_flow_aggregate",
            missing_reason="no_flow_sample",
            inactive_reason="flow_inactive",
            stale_after=timedelta(seconds=settings.NAS_FLOW_STALE_AFTER_SECONDS),
            disabled=not bool(nas_obj.is_enabled),
        )
        if flow_channel.reason is None:
            flow_channel = flow_channel.model_copy(
                update={
                    "reason": "flow_active"
                    if flow_channel.state == "healthy"
                    else "no_flow_sample",
                },
            )

        dns_channel = _build_page_telemetry_channel(
            active=None,
            observed_at=dns_seen.get(nas_obj.nasname),
            channel="dns",
            source="rust_dns_syslog",
            missing_reason="no_dns_sample",
            inactive_reason="dns_inactive",
            stale_after=timedelta(minutes=15),
            disabled=not bool(nas_obj.is_enabled),
        )
        if dns_channel.reason is None:
            dns_channel = dns_channel.model_copy(update={"reason": "dns_active"})

        telemetry_fields = {
            "is_online": is_online_val,
            "is_snmp_active": is_snmp_val,
            "is_radius_active": is_rad_val,
            "last_radius_seen": last_radius_seen_val,
            "cpu_percent": cpu_percent,
            "cpu_temperature": cpu_temp,
            "memory_percent": mem_percent,
            # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Project verified dynamic storage and provenance metadata.
            # REASON  : Rust Redis state carried valid FixedDisk metrics, but this
            #           endpoint's manual overlay discarded them before serialization.
            # IMPACT  : /nas/page and NAS table/detail storage contracts.
            # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
            "storage_percent": storage_percent,
            "storage_size_bytes": storage_size_bytes,
            "memory_metric_source": tel.get("memory_metric_source"),
            "memory_metric_reason": tel.get("memory_metric_reason"),
            "storage_metric_source": tel.get("storage_metric_source"),
            "storage_metric_reason": storage_metric_reason,
            "storage_semantics": tel.get("storage_semantics"),
            "snmp_profile_version": tel.get("snmp_profile_version"),
            "uptime_seconds": uptime_sec,
            "active_sessions": active_sess,
            "traffic_in_bps": traffic_in,
            "traffic_out_bps": traffic_out,
            "latency_ms": latency_val,
            "packet_loss": row[13],
            "availability_pct": row[14],
            "last_seen": last_seen_val,
            "mac_address": tel.get("mac_address", row[16]),
            "site_name": row[17],
            "rack_name": row[18],
            "interfaces": interfaces_list,
            "telemetry_channels": NasTelemetryChannels(
                icmp=icmp_channel,
                snmp=snmp_channel,
                radius=radius_channel,
                flow=flow_channel,
                dns=dns_channel,
            ),
        }

        # [PHASE-1C] Derive overall freshness from telemetry channels
        _fp = get_freshness_policy()
        _channel_raw_states = [
            ch.get("state", "unknown")
            for ch in telemetry_fields["telemetry_channels"].model_dump().values()
            if isinstance(ch, dict) and ch.get("state") not in (None, "unknown")
        ]
        _channel_mapped = []
        for _cs in _channel_raw_states:
            if _cs == "healthy":
                _channel_mapped.append("fresh")
            elif _cs in ("degraded", "stale"):
                _channel_mapped.append("stale")
            else:
                _channel_mapped.append("no_sample")
        telemetry_fields["overall_freshness_state"] = (
            _fp.derive_overall_state(_channel_mapped) if _channel_mapped else "unknown"
        )
        telemetry_fields["freshness_policy_version"] = "v1"

        if not nas_obj.is_enabled and not nas_obj.is_monitored:
            telemetry_fields["is_online"] = False
            telemetry_fields["is_snmp_active"] = False
            telemetry_fields["is_radius_active"] = False
            telemetry_fields["traffic_in_bps"] = None
            telemetry_fields["traffic_out_bps"] = None
            telemetry_fields["active_sessions"] = None
            telemetry_fields["interfaces"] = []

        for key, val in telemetry_fields.items():
            setattr(nas_read, key, val)
        nas_list.append(nas_read)

    # Next cursor — composite (key_value, id) token; legacy int for id-sort.
    next_cursor = None
    if has_more and items:
        last_nas = items[-1][0]
        last_key = getattr(last_nas, sort_field, None)
        if uses_coalesce and last_key is None:
            last_key = ""
        next_cursor = _encode_cursor(last_key, int(last_nas.id))

    return NasInventoryPage(
        items=nas_list,
        meta=NasInventoryMeta(
            next_cursor=next_cursor,
            has_more=has_more,
            total=total,
            page_size=limit_val,
            snapshot_at=now,
        ),
    )


@router.post(
    "/nas",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_nas(
    *,
    session: deps.SessionDep,
    nas_in: NasCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> NasRead:
    """Register new NAS.

    Security: Logs to audit trail.
    """
    nas = await nas_service.create(
        session,
        obj_in=nas_in,
        created_by=current_user.username,
    )

    # Audit logging
    await audit_service.log_action(
        session,
        action="nas.create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id=str(nas.id),
        ip_address=request_context.get("client_ip"),
        details={"shortname": nas.shortname, "nasname": nas.nasname},
    )

    return NasRead.model_validate(nas)


# [2026-05-03] Antigravity
# CHANGE  : Moved /nas/export/xlsx and /nas/import/template BEFORE /nas/{nas_id}
# REASON  : FastAPI route ordering bug — static path segments must precede parameterized
#           routes. When /nas/{nas_id} was first, FastAPI would match "export" and
#           "import" as the nas_id value and return 404 Not Found.
# IMPACT  : NAS Export and Import Template download endpoints
# REF     : NAS-EXPORT-404-FIX


@router.get(
    "/nas/export/xlsx",
    summary="Export All NAS to XLSX",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def export_nas_xlsx(
    *,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> Any:
    """Export all registered NAS devices to XLSX format.
    Optimized with StreamingResponse to prevent memory spikes and connection timeouts.
    """
    from fastapi.responses import StreamingResponse
    from sqlalchemy.orm import selectinload

    from app.domains.radius.services.nas_import_service import (
        nas_import_service,
    )

    try:
        # 1. Fetch data with explicit relation loading to avoid MissingGreenlet in async
        stmt = (
            select(Nas).options(selectinload(Nas.site)).where(Nas.is_deleted == False)
        )
        result = await session.execute(stmt)
        devices = list(result.scalars().all())

        # 2. Audit logging
        await audit_service.log_action(
            session,
            action="nas.export",
            user_id=current_user.id,
            username=current_user.username,
            entity_type="Nas",
            entity_id="bulk_export",
            ip_address=request_context.get("client_ip"),
            details={"count": len(devices), "format": "xlsx"},
        )

        # 3. Generate content
        xlsx_content = await nas_import_service.export_nas_to_xlsx(devices)

        # 4. Stream response
        timestamp = datetime.now(UTC).strftime("%Y%m%d_%H%M")
        filename = f"nas_registry_export_{timestamp}.xlsx"

        return StreamingResponse(
            io.BytesIO(xlsx_content),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Access-Control-Expose-Headers": "Content-Disposition",
            },
        )
    except Exception as e:
        logger.exception("nas.export.failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Infrastructure export failed: {e!s}",
        ) from e


# [2026-05-19] engineer@sistem.id
# CHANGE  : Removed trailing slash from `/nas/import/template` path.
# REASON  : Prevents 307 redirects (to internal http://backend:8000) when Next.js proxy matches and forwards unslashed path.
# IMPACT  : NAS template download routing stability and file integrity.
# REF     : none
@router.get(
    "/nas/import/template",
    summary="Download NAS Import Template",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
    response_class=Response,
)
async def get_nas_import_template(
    format: Literal["csv", "xlsx"] = "xlsx",
) -> Any:
    """Get sample template for bulk NAS import (CSV or XLSX)."""
    from app.domains.radius.services.nas_import_service import (
        nas_import_service,
    )

    if format == "xlsx":
        content = nas_import_service.generate_sample_xlsx()
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = "nas_import_template.xlsx"
    else:
        content = nas_import_service.generate_sample_csv()
        media_type = "text/csv"
        filename = "nas_import_template.csv"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get(
    "/nas/{nas_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_nas_by_id(
    nas_id: int,
    session: deps.SessionDep,
) -> NasRead:
    """Get NAS by ID."""
    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")
    return NasRead.model_validate(nas)


@router.patch(
    "/nas/{nas_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_nas(
    *,
    session: deps.SessionDep,
    nas_id: int,
    nas_in: NasUpdate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> NasRead:
    """Update NAS with audit logging."""
    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    nas = await nas_service.update(
        session,
        db_obj=nas,
        obj_in=nas_in,
        updated_by=current_user.username,
    )

    # Audit logging
    await audit_service.log_action(
        session,
        action="nas.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id=str(nas_id),
        ip_address=request_context.get("client_ip"),
    )

    return NasRead.model_validate(nas)


@router.delete(
    "/nas/{nas_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_nas(
    *,
    session: deps.SessionDep,
    nas_id: int,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> NasRead:
    """Delete NAS with audit logging."""
    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Audit logging BEFORE delete
    await audit_service.log_action(
        session,
        action="nas.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id=str(nas_id),
        ip_address=request_context.get("client_ip"),
        details={"shortname": nas.shortname},
        severity="warning",
    )

    deleted = await nas_service.remove(session, id=nas_id)
    return NasRead.model_validate(deleted)


# =============================================================================


@router.get(
    "/nas/{nas_id}/health",
    summary="Check Single NAS Health",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def check_nas_health(
    session: deps.SessionDep,
    nas_id: int,
) -> StandardJSONResponse:
    """Check health of a specific NAS device."""
    from app.domains.radius.services.nas_health_service import nas_health_service

    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    result = await nas_health_service.check_nas(nas)
    return StandardJSONResponse(content=result.model_dump())


# [2026-05-19] engineer@sistem.id
# CHANGE  : Added probe_nas_radius_link endpoint.
# REASON  : Implements active synthetic Disconnect-Request probe to test bidirectional NAS/RADIUS secret validation and UDP routing.
# IMPACT  : RADIUS router, NAS diagnostics
# REF     : none
# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Require the dedicated RADIUS CoA permission for the active probe endpoint.
# REASON      : A UDP 3799 Disconnect-Request is an active control-plane operation, not a read-only query.
# RISK        : Existing callers with only radius:read will receive 403 until granted radius:coa.
# MITIGATION  : Apply the same contract to both slash variants; frontend controls are gated separately and backend authorization remains authoritative.
# TESTING     : APIRoute dependency regression coverage for both route variants.
# APPROVAL    : Pending repository review.
# REF         : NAS-PROBE-RBAC-2026-09-03
# ============================================================
@router.post(
    "/nas/{nas_id}/probe-radius",
    summary="Active Bidirectional RADIUS Probe",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_COA))],
)
@router.post(
    "/nas/{nas_id}/probe-radius/",
    include_in_schema=False,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_COA))],
)
async def probe_nas_radius_link(
    *,
    session: deps.SessionDep,
    nas_id: int,
) -> StandardJSONResponse:
    """Active Bidirectional RADIUS Probe using standard Disconnect-Request signatures."""
    import asyncio
    import hashlib
    import socket
    import struct
    from datetime import UTC, datetime

    from sqlalchemy import select

    from app.domains.observability.models.monitoring_model import DeviceStatus

    nas = await nas_service.get(session, id=nas_id)
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    if not nas.secret:
        return StandardJSONResponse(
            status_code=400,
            content={
                "status": "error",
                "message": "NAS has no shared secret configured.",
            },
        )

    port = 3799
    nas_ip = nas.nasname

    # Construct standard RFC 3576 Disconnect-Request
    code = 40
    identifier = 1

    # Dummy user attribute: User-Name (Type 1)
    username_val = b"cniap-probe"
    username_attr = b"\x01" + struct.pack("!B", 2 + len(username_val)) + username_val

    length = 20 + len(username_attr)
    header = struct.pack("!BBH", code, identifier, length)
    zero_authenticator = b"\x00" * 16

    # MD5 hash calculations: MD5(Code + ID + Length + 16 Zeros + Attributes + Secret)
    data_to_hash = (
        header + zero_authenticator + username_attr + nas.secret.encode("utf-8")
    )
    authenticator = hashlib.md5(data_to_hash).digest()  # noqa: S324

    packet = header + authenticator + username_attr

    success = False
    message = ""

    def _sync_udp_probe() -> bytes:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(2.0)
        try:
            s.sendto(packet, (nas_ip, port))
            return s.recv(1024)
        finally:
            s.close()

    try:
        response_data = await asyncio.to_thread(_sync_udp_probe)
        if len(response_data) >= 20:
            resp_code, _resp_id, _resp_len = struct.unpack(
                "!BBH",
                response_data[:4],
            )
            if resp_code in (41, 42):
                success = True
                message = "Active loopback successful. NAS successfully authenticated the Disconnect-Request."
            else:
                message = f"Received invalid response code: {resp_code}"
        else:
            message = "Received invalid packet size from NAS."
    except TimeoutError:
        message = "UDP Port 3799 response timeout. Verify NAS has CoA enabled, firewall is open, and secret is correct."
    except ConnectionRefusedError:
        message = "Connection refused (ICMP Port Unreachable). NAS is not listening on UDP Port 3799 (CoA disabled)."
    except Exception as e:
        message = f"Probe execution failed: {e.__class__.__name__} - {e!s}"

    # Update database DeviceStatus
    stmt = select(DeviceStatus).where(DeviceStatus.nas_id == nas_id)
    db_res = await session.execute(stmt)
    status_row = db_res.scalars().first()

    if not status_row:
        status_row = DeviceStatus(nas_id=nas_id)

    status_row.is_radius_active = success
    if success:
        status_row.last_radius_seen = datetime.now(UTC)
    session.add(status_row)
    await session.commit()

    return StandardJSONResponse(
        content={
            "status": "success",
            "is_active": success,
            "message": message,
            "last_radius_seen": (
                status_row.last_radius_seen.isoformat()
                if status_row.last_radius_seen
                else None
            ),
        },
    )


# [2026-05-21] Codex
# CHANGE  : Expose a typed NAS flow summary read endpoint.
# REASON  : NAS analytics drilldown reads Rust aggregates through FastAPI RBAC.
# IMPACT  : NAS router and frontend flow summary query.
# REF     : NAS-RUST-FLOW-SUMMARY
@router.get(
    "/nas/{nas_id}/flow-summary",
    summary="Get NAS Rust Flow Summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_flow_summary(
    session: deps.SessionDep,
    nas_id: int,
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> NasFlowSummary:
    """Read the Rust aggregate flow model for one NAS."""
    summary = await nas_service.get_flow_summary(session, nas_id=nas_id, hours=hours)
    if not summary:
        raise HTTPException(status_code=404, detail="NAS not found")
    return summary


@router.get(
    "/nas/{nas_id}/diagnostics",
    summary="Get Detailed NAS Diagnostics",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_diagnostics(
    session: deps.SessionDep,
    nas_id: int,
    hours: Annotated[int, Query(ge=1, le=168)] = 24,
) -> StandardJSONResponse:
    """[2026-05-08] Antigravity
    CHANGE  : Added high-fidelity diagnostic endpoint for NAS observability.
    REASON  : Support NOC-grade L1 vs L2 traffic correlation.
    IMPACT  : NAS Control Center Diagnostics.
    """
    data = await nas_service.get_diagnostics(session, nas_id=nas_id, hours=hours)
    return StandardJSONResponse(content=data)


# =============================================================================
# NAS BULK IMPORT
# =============================================================================


@router.post(
    "/nas/import",
    summary="Bulk Import NAS Devices (CSV/XLSX)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def import_nas_bulk(
    *,
    session: deps.SessionDep,
    file: UploadFile,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
    skip_duplicates: Annotated[
        bool,
        Query(description="Skip existing NAS instead of error"),
    ] = True,
    atomic: Annotated[
        bool,
        Query(
            description="Reject the whole batch when any row fails validation",
        ),
    ] = True,
) -> NasImportResult:
    """Bulk import NAS devices from CSV or XLSX file.

    [CSV Format]:
    nasname,shortname,type,description,secret
    203.0.113.1,CORE-GW,mikrotik,Core Gateway,
    203.0.113.2,AP-LAB-01,ubiquiti,AP Lab TIK,MySecret123

    [XLSX Format]:
    Same columns as CSV in the first sheet.
    """
    from app.domains.radius.services.nas_import_service import (
        nas_import_service,
    )

    filename = file.filename or ""
    is_xlsx = filename.endswith(".xlsx")
    is_csv = filename.endswith(".csv")

    if not is_xlsx and not is_csv:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be a CSV (.csv) or XLSX (.xlsx) file",
        )

    # Audit logging
    await audit_service.log_action(
        session,
        action="nas.bulk_import",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Nas",
        entity_id="bulk",
        ip_address=request_context.get("client_ip"),
        details={
            "filename": filename,
            "skip_duplicates": skip_duplicates,
            "atomic": atomic,
        },
    )

    # Perform import
    if is_xlsx:
        content = await file.read()
        return await nas_import_service.import_nas_from_xlsx(
            session,
            file_content=content,
            skip_duplicates=skip_duplicates,
            created_by=current_user.username,
            atomic=atomic,
        )
    else:
        try:
            content = await file.read()
            csv_content = content.decode("utf-8")
        except UnicodeDecodeError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CSV file must be UTF-8 encoded",
            ) from e

        return await nas_import_service.import_nas_from_csv(
            session,
            csv_content=csv_content,
            skip_duplicates=skip_duplicates,
            created_by=current_user.username,
            atomic=atomic,
        )


# =============================================================================
# RADIUS PROFILES (Groups) - Full CRUD
# =============================================================================


@router.get(
    "/profiles",
    summary="List RADIUS Profiles",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def list_radius_profiles(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> StandardJSONResponse:
    """List all NMS RADIUS Profiles (Groups)."""
    stmt = select(RadiusProfile).offset(skip).limit(limit)
    result = await session.execute(stmt)
    profiles = result.scalars().all()
    profile_list = [RadiusProfileRead.model_validate(p) for p in profiles]
    return StandardJSONResponse(content=[p.model_dump() for p in profile_list])


@router.post(
    "/profiles",
    summary="Create RADIUS Profile",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_radius_profile(
    *,
    session: deps.SessionDep,
    profile_in: RadiusProfileCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> RadiusProfileRead:
    """Create new RADIUS Profile and sync to FreeRADIUS tables."""
    profile = await profile_service.create_profile(
        session,
        payload=profile_in,
        created_by=current_user.username,
    )

    # Audit
    await audit_service.log_action(
        session,
        action="radius_profile.create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusProfile",
        entity_id=str(profile.id),
        ip_address=request_context.get("client_ip"),
        details={"name": profile.name},
    )

    return RadiusProfileRead.model_validate(profile)


@router.get(
    "/profiles/{profile_id}",
    summary="Get RADIUS Profile Details",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_radius_profile(
    profile_id: int,
    session: deps.SessionDep,
) -> RadiusProfileRead:
    """Get details of a specific RADIUS profile by ID."""
    profile = await session.get(RadiusProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return RadiusProfileRead.model_validate(profile)


@router.patch(
    "/profiles/{profile_id}",
    summary="Update RADIUS Profile",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_radius_profile(
    *,
    session: deps.SessionDep,
    profile_id: int,
    profile_in: RadiusProfileUpdate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> RadiusProfileRead:
    """Update RADIUS Profile and re-sync to FreeRADIUS."""
    profile = await profile_service.update_profile(
        session,
        profile_id=profile_id,
        payload=profile_in,
        updated_by=current_user.username,
    )
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    # Audit
    await audit_service.log_action(
        session,
        action="radius_profile.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusProfile",
        entity_id=str(profile_id),
        ip_address=request_context.get("client_ip"),
    )

    return RadiusProfileRead.model_validate(profile)


@router.delete(
    "/profiles/{profile_id}",
    summary="Delete RADIUS Profile",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_radius_profile(
    *,
    session: deps.SessionDep,
    profile_id: int,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict:
    """Delete RADIUS Profile and clean up associated FreeRADIUS entries."""
    profile = await session.get(RadiusProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    # Audit
    await audit_service.log_action(
        session,
        action="radius_profile.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusProfile",
        entity_id=str(profile_id),
        ip_address=request_context.get("client_ip"),
        details={"name": profile.name},
        severity="warning",
    )

    # Use internal service logic for cleanup (Atomic radgroup* cleanup)
    success = await profile_service.delete_profile(session, profile_id=profile_id)
    if not success:
        raise HTTPException(status_code=404, detail="Profile not found")

    await session.commit()
    return StandardJSONResponse(message=f"Profile {profile_id} deleted")


# =============================================================================
# BANDWIDTH PROFILES (QoS Templates)
# =============================================================================


@router.get(
    "/bandwidth-profiles",
    summary="List Bandwidth Profiles",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def list_bandwidth_profiles(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> StandardJSONResponse:
    """List all Bandwidth QoS Templates."""
    profiles = await qos_service.get_multi(session, skip=skip, limit=limit)
    profile_list = [RadiusBandwidthProfileRead.model_validate(p) for p in profiles]
    return StandardJSONResponse(content=[p.model_dump() for p in profile_list])


@router.post(
    "/bandwidth-profiles",
    summary="Create Bandwidth Profile",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_bandwidth_profile(
    *,
    session: deps.SessionDep,
    profile_in: RadiusBandwidthProfileCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> RadiusBandwidthProfileRead:
    """Create new Bandwidth QoS Template."""
    profile = await qos_service.create(
        session,
        obj_in=profile_in,
        created_by=current_user.username,
    )

    # Audit
    await audit_service.log_action(
        session,
        action="bandwidth_profile.create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusBandwidthProfile",
        entity_id=str(profile.id),
        ip_address=request_context.get("client_ip"),
        details={"name": profile.name},
    )

    return RadiusBandwidthProfileRead.model_validate(profile)


@router.get(
    "/bandwidth-profiles/{profile_id}",
    summary="Get Bandwidth Profile Details",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_bandwidth_profile(
    profile_id: int,
    session: deps.SessionDep,
) -> RadiusBandwidthProfileRead:
    """Get details of a specific Bandwidth Profile."""
    profile = await qos_service.get(session, id=profile_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")
    return RadiusBandwidthProfileRead.model_validate(profile)


@router.patch(
    "/bandwidth-profiles/{profile_id}",
    summary="Update Bandwidth Profile",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_bandwidth_profile(
    *,
    session: deps.SessionDep,
    profile_id: int,
    profile_in: RadiusBandwidthProfileUpdate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> RadiusBandwidthProfileRead:
    """Update Bandwidth QoS Template."""
    db_obj = await qos_service.get(session, id=profile_id)
    if not db_obj:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")

    profile = await qos_service.update(
        session,
        db_obj=db_obj,
        obj_in=profile_in,
        updated_by=current_user.username,
    )

    # Audit
    await audit_service.log_action(
        session,
        action="bandwidth_profile.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusBandwidthProfile",
        entity_id=str(profile_id),
        ip_address=request_context.get("client_ip"),
    )

    return RadiusBandwidthProfileRead.model_validate(profile)


@router.delete(
    "/bandwidth-profiles/{profile_id}",
    summary="Delete Bandwidth Profile",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_bandwidth_profile(
    *,
    session: deps.SessionDep,
    profile_id: int,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict:
    """Delete Bandwidth QoS Template."""
    db_obj = await qos_service.get(session, id=profile_id)
    if not db_obj:
        raise HTTPException(status_code=404, detail="Bandwidth Profile not found")

    # Audit
    await audit_service.log_action(
        session,
        action="bandwidth_profile.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusBandwidthProfile",
        entity_id=str(profile_id),
        ip_address=request_context.get("client_ip"),
        details={"name": db_obj.name},
        severity="warning",
    )

    await qos_service.remove(session, id=profile_id, hard_delete=True)
    return StandardJSONResponse(message=f"Bandwidth Profile {profile_id} deleted")


# Keep Legacy /groups for backward compatibility if needed, but point to Profiles
@router.get(
    "/groups",
    summary="List RADIUS Groups (Legacy Alias)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def list_radius_groups(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
) -> StandardJSONResponse:
    """Legacy alias for listing profiles as groups."""
    stmt = select(RadiusProfile).offset(skip).limit(limit)
    result = await session.execute(stmt)
    profiles = result.scalars().all()
    profile_list = [RadiusProfileRead.model_validate(p) for p in profiles]
    return StandardJSONResponse(content=[p.model_dump() for p in profile_list])


# =============================================================================
# RADIUS USER MANAGEMENT
# =============================================================================


@router.get(
    "/users/stats/distribution",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_distribution(
    session: deps.SessionDep,
) -> list[dict[str, Any]]:
    """Get user distribution by group.
    Returns: List of {name: groupname, users: count}
    """
    stmt = (
        select(RadUserGroup.groupname, func.count().label("count"))
        .group_by(RadUserGroup.groupname)
        .order_by(func.count().desc())
    )
    result = await session.execute(stmt)
    rows = result.all()

    # If no groups, we might want to return Empty or Untagged?
    # For now, just return what we have.
    data = [{"name": r[0] or "Unassigned", "users": r[1]} for r in rows]
    return StandardJSONResponse(content=data)


@router.get(
    "/users",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_radius_users(
    session: deps.SessionDep,
    skip: int = 0,
    limit: int = 100,
    q: str | None = None,
) -> StandardJSONResponse:
    """List Radius Users.
    Note: Since Radius users are distributed across tables, we list distinct usernames from RadCheck.
    """
    stmt = select(distinct(RadCheck.username)).order_by(RadCheck.username).offset(skip).limit(limit)
    if q:
        stmt = (
            select(distinct(RadCheck.username))
            .where(RadCheck.username.contains(q))
            .order_by(RadCheck.username)
            .offset(skip)
            .limit(limit)
        )

    result = await session.execute(stmt)
    usernames = result.scalars().all()

    # Optimized Bulk Fetch to prevent N+1 Queries
    users = await radius_service.get_users_details_bulk(session, usernames=usernames)  # type: ignore
    return StandardJSONResponse(content=[u.model_dump() for u in users])


@router.get(
    "/users/{username}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def read_radius_user(
    username: str,
    session: deps.SessionDep,
) -> RadiusUserRead:
    """Get Radius User Details."""
    user = await radius_service.get_user_details(session, username=username)
    if not user:
        raise HTTPException(status_code=404, detail="Radius User not found")
    return user


@router.post(
    "/users",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_radius_user(
    *,
    session: deps.SessionDep,
    user_in: RadiusUserCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> StandardJSONResponse:
    """Create Radius User with audit logging."""
    try:
        await radius_service.create_user(
            session,
            user_in=user_in,
            created_by=current_user.username,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    # Audit logging (don't log password!)
    await audit_service.log_action(
        session,
        action="radius_user.create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=user_in.username,
        ip_address=request_context.get("client_ip"),
        details={"groups": user_in.groups},
    )

    return StandardJSONResponse(content={"username": user_in.username})


@router.post(
    "/users/bulk",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
    status_code=status.HTTP_201_CREATED,
)
async def create_radius_users_bulk(
    *,
    session: deps.SessionDep,
    bulk_in: RadiusUserBulkCreate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> StandardJSONResponse:
    """Bulk create Radius Users via JSON payload."""
    results = await radius_service.bulk_create_users(
        session,
        bulk_in=bulk_in,
        created_by=current_user.username,
    )

    # Audit logging
    await audit_service.log_action(
        session,
        action="radius_user.bulk_create",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=f"bulk_{len(results['created'])}",
        ip_address=request_context.get("client_ip"),
        details={
            "created_count": len(results["created"]),
            "failed_count": len(results["failed"]),
        },
    )

    return StandardJSONResponse(content=results)


@router.patch(
    "/users/{username}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_radius_user(
    *,
    session: deps.SessionDep,
    username: str,
    user_in: RadiusUserUpdate,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Update Radius User with audit logging."""
    result = await radius_service.update_user(
        session,
        username=username,
        user_in=user_in,
        updated_by=current_user.username,
    )
    if not result:
        raise HTTPException(status_code=404, detail="Radius User not found")

    # Audit logging
    await audit_service.log_action(
        session,
        action="radius_user.update",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=username,
        ip_address=request_context.get("client_ip"),
    )

    return StandardJSONResponse(content={"username": username})


@router.delete(
    "/users/{username}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_radius_user(
    *,
    session: deps.SessionDep,
    username: str,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Delete Radius User with audit logging."""
    # Audit BEFORE delete
    await audit_service.log_action(
        session,
        action="radius_user.delete",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=username,
        ip_address=request_context.get("client_ip"),
        severity="warning",
    )

    # Perform deletion
    success = await radius_service.delete_user(session, username=username)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Radius user '{username}' not found or could not be deleted.",
        )

    await session.commit()
    return StandardJSONResponse(message=f"User {username} deleted")


# =============================================================================
# BULK USER IMPORT
# =============================================================================


@router.post(
    "/users/import",
    summary="Bulk Import Users (CSV/XLSX)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def import_users_csv(
    *,
    session: deps.SessionDep,
    file: UploadFile,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
    skip_duplicates: Annotated[
        bool,
        Query(description="Skip existing users instead of error"),
    ] = True,
) -> ImportResult:
    """Bulk import RADIUS users from CSV or XLSX file.

    [CSV Format]:
    username,password,groups,comment
    john.doe,Pass1234,mahasiswa,Angkatan 2024

    [XLSX Format]:
    Same columns as CSV in the first sheet.
    """
    from app.domains.radius.services.import_service import import_service

    filename = file.filename or ""
    is_xlsx = filename.endswith(".xlsx")
    is_csv = filename.endswith(".csv")

    if not is_xlsx and not is_csv:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be a CSV (.csv) or XLSX (.xlsx) file",
        )

    # Audit logging BEFORE import
    await audit_service.log_action(
        session,
        action="radius_user.bulk_import",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id="bulk",
        ip_address=request_context.get("client_ip"),
        details={"filename": filename, "skip_duplicates": skip_duplicates},
    )

    # Perform import
    if is_xlsx:
        content = await file.read()
        return await import_service.import_users_from_xlsx(
            session,
            file_content=content,
            skip_duplicates=skip_duplicates,
            created_by=current_user.username,
        )
    else:
        try:
            content = await file.read()
            csv_content = content.decode("utf-8")
        except UnicodeDecodeError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CSV file must be UTF-8 encoded",
            ) from e

        return await import_service.import_users_from_csv(
            session,
            csv_content=csv_content,
            skip_duplicates=skip_duplicates,
            created_by=current_user.username,
        )


# [2026-05-19] engineer@sistem.id
# CHANGE  : Removed trailing slash from `/users/import/template` path.
# REASON  : Prevents 307 redirects (to internal http://backend:8000) when Next.js proxy matches and forwards unslashed path.
# IMPACT  : User template download routing stability and file integrity.
# REF     : none
@router.get(
    "/users/import/template",
    summary="Download Import Template (CSV/XLSX)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
    response_class=Response,
)
async def get_import_template(
    format: Literal["csv", "xlsx"] = "xlsx",
) -> Any:
    """Get sample template for bulk user import (CSV or XLSX)."""
    from app.domains.radius.services.import_service import import_service

    if format == "xlsx":
        content = import_service.generate_sample_xlsx()
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = "user_import_template.xlsx"
    else:
        content = import_service.generate_sample_csv()
        media_type = "text/csv"
        filename = "user_import_template.csv"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# =============================================================================
# SESSION MANAGEMENT (Zero Trust: Monitor Active Sessions)
# =============================================================================


@router.get(
    "/sessions/active",
    summary="Get Active Sessions",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_active_sessions(
    session: deps.SessionDep,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    nas_ip: str | None = None,
    username: str | None = None,
) -> StandardJSONResponse:
    """Get currently active RADIUS sessions (sessions without acctstoptime).

    Zero Trust: Visibility into all active network sessions.
    """
    stmt = (
        select(
            RadAcct.username,
            RadAcct.nasipaddress,
            RadAcct.framedipaddress,
            RadAcct.acctsessionid,
            RadAcct.acctstarttime,
            RadAcct.acctinputoctets,
            RadAcct.acctoutputoctets,
            RadAcct.callingstationid,
            RadiusUserMetadata.full_name,
        )
        .outerjoin(RadiusUserMetadata, RadAcct.username == RadiusUserMetadata.username)
        .where(RadAcct.acctstoptime.is_(None))  # type: ignore[union-attr]
        .order_by(RadAcct.acctstarttime.desc())  # type: ignore[union-attr]
        .limit(limit)
    )

    if nas_ip:
        stmt = stmt.where(RadAcct.nasipaddress == nas_ip)
    if username:
        stmt = stmt.where(RadAcct.username == username)

    result = await session.execute(stmt)
    rows = result.all()

    active_sessions: list[dict[str, Any]] = []
    for row in rows:
        duration = None
        if row.acctstarttime:
            start_utc = (
                row.acctstarttime.replace(tzinfo=UTC)
                if row.acctstarttime.tzinfo is None
                else row.acctstarttime
            )
            duration = int((datetime.now(UTC) - start_utc).total_seconds())

        active_sessions.append(
            {
                "username": row.username,
                "full_name": row.full_name,
                "nas_ip_address": row.nasipaddress,
                "framed_ip_address": row.framedipaddress,
                "acct_session_id": row.acctsessionid,
                "acct_start_time": row.acctstarttime.isoformat()
                if row.acctstarttime
                else None,
                "acct_input_octets": row.acctinputoctets or 0,
                "acct_output_octets": row.acctoutputoctets or 0,
                "duration_seconds": duration,
                "mac_address": row.callingstationid,
            },
        )

    # Enrich with device intelligence
    for session_dict in active_sessions:
        if session_dict["mac_address"]:
            intel = await device_intelligence_service.classify_device(
                session_dict["mac_address"],
                db_session=session,
            )
            session_dict["vendor"] = intel["vendor"]
            session_dict["hostname"] = intel["hostname"]
            session_dict["os"] = (
                intel["os"].get("family")
                if isinstance(intel["os"], dict)
                else intel["os"]
            )
            session_dict["device_type"] = intel["device_type"]
        else:
            session_dict["vendor"] = None
            session_dict["hostname"] = None
            session_dict["os"] = None
            session_dict["device_type"] = None

    return StandardJSONResponse(content=active_sessions)


@router.get(
    "/sessions/count",
    summary="Get Session Counts",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_session_counts(
    session: deps.SessionDep,
) -> dict[str, int]:
    """Get session count statistics (Cached)."""
    from app.domains.radius.services.radius_stats_service import radius_stats_service

    return await radius_stats_service.get_session_stats(session)


# =============================================================================
# CHANGE OF AUTHORIZATION (RFC 5176)
# =============================================================================


@router.post(
    "/sessions/disconnect",
    summary="Disconnect Session (CoA)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def disconnect_session(
    *,
    session: deps.SessionDep,
    request: SessionDisconnectRequest,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Send Disconnect-Request (RFC 5176) to NAS.

    Zero Trust: Force immediate session termination.

    Note: NAS must support CoA and have correct shared secret.
    """
    # Validation
    if not request.username and not request.session_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Must provide username or session_id",
        )

    # Audit logging BEFORE action
    await audit_service.log_action(
        session,
        action="radius.coa.disconnect",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusSession",
        entity_id=request.session_id or request.username,
        ip_address=request_context.get("client_ip"),
        details={"nas_ip": request.nas_ip, "target_user": request.username},
        severity="warning",
    )

    # If nas_secret is not provided, look it up
    nas_secret = request.nas_secret
    if not nas_secret:
        # Look up NAS
        nas = await nas_service.get_by_any_ip(session, ip_or_hostname=request.nas_ip)
        if not nas or not nas.secret:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="NAS not found or no secret configured",
            )
        nas_secret = SecretStr(nas.secret)

    # [2026-05-06] Antigravity
    # CHANGE  : Resolve full session context (IP/MAC) before disconnect
    # REASON  : MikroTik requires Framed-IP-Address for reliable session matching.
    # IMPACT  : Individual session disconnect endpoint
    stmt = select(RadAcct).where(
        RadAcct.acctsessionid == request.session_id,
        RadAcct.acctstoptime.is_(None),
    )
    if request.username and request.username != "unknown":
        stmt = stmt.where(RadAcct.username == request.username)

    res = await session.execute(stmt)
    acct = res.scalars().first()

    target_username = request.username
    if (not target_username or target_username == "unknown") and acct:
        target_username = acct.username

    logger.info(
        "radius.coa.disconnect.debug",
        request_username=request.username,
        resolved_username=target_username,
        nas_ip=request.nas_ip,
        session_id=request.session_id,
        framed_ip=str(acct.framedipaddress) if acct and acct.framedipaddress else None,
        calling_station_id=acct.callingstationid if acct else None,
    )

    # Send CoA
    success = await radius_coa_service.send_disconnect_request(
        nas_ip=request.nas_ip,
        secret=nas_secret,
        username=target_username,
        session_id=request.session_id,
        session=session,
        framed_ip=str(acct.framedipaddress) if acct and acct.framedipaddress else None,
        calling_station_id=acct.callingstationid if acct else None,
    )

    if success:
        await session.commit()
        return StandardJSONResponse(
            content={"engine": "go"},
            message="Disconnect request sent",
        )

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Failed to send disconnect request to NAS",
    )


@router.post(
    "/sessions/disconnect-user/{username}",
    summary="Disconnect All Sessions for User (CoA)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def disconnect_user_sessions(
    *,
    username: str,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, Any]:
    """Disconnect **all** active RADIUS sessions for a given username via CoA (RFC 5176).

    Convenience alias — finds all active sessions for the user and sends
    Disconnect-Request to each NAS.

    [SECURITY] Requires RADIUS_WRITE permission.
    [AUDIT] Action logged before execution.
    """
    from sqlalchemy import text as sa_text

    # Audit BEFORE action
    await audit_service.log_action(
        session,
        action="radius.coa.disconnect_user",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusUser",
        entity_id=username,
        ip_address=request_context.get("client_ip"),
        details={"target_user": username},
        severity="warning",
    )

    # Find active sessions
    result = await session.execute(
        sa_text("""
            SELECT acctsessionid, nasipaddress, framedipaddress, callingstationid
            FROM radacct
            WHERE username = :username AND acctstoptime IS NULL
            LIMIT 20
        """),
        {"username": username},
    )
    active_sessions = result.fetchall()

    if not active_sessions:
        return {
            "status": "success",
            "message": "No active sessions found",
            "disconnected": 0,
        }

    disconnected = 0
    for acct_session_id, nas_ip, framed_ip, calling_station_id in active_sessions:
        # [2026-05-05] Antigravity
        # CHANGE  : Cast nas_ip to str before NAS lookup and CoA dispatch
        # REASON  : Raw asyncpg SQL returns INET columns as IPv4Address objects.
        #           Passing IPv4Address to VARCHAR-bound queries raises DataError.
        #           str() is the canonical safe conversion.
        # IMPACT  : disconnect_user_sessions endpoint CoA path
        # REF     : none
        nas_ip_str = str(nas_ip)
        nas = await nas_service.get_by_any_ip(session, ip_or_hostname=nas_ip_str)
        if not nas or not nas.secret:
            continue
        logger.info(
            "radius.coa.debug_before_send",
            nas_ip=nas_ip_str,
            username=username,
            session_id=acct_session_id,
            framed_ip=str(framed_ip) if framed_ip else None,
            calling_station_id=calling_station_id,
        )
        ok = await radius_coa_service.send_disconnect_request(
            nas_ip=nas_ip_str,
            secret=SecretStr(nas.secret),
            username=username,
            session_id=acct_session_id,
            session=session,
            framed_ip=str(framed_ip) if framed_ip else None,
            calling_station_id=calling_station_id,
        )
        if ok:
            disconnected += 1

    if disconnected > 0:
        await session.commit()

    return StandardJSONResponse(
        content={
            "disconnected": disconnected,
            "total_sessions": len(active_sessions),
        },
        message=f"Disconnected {disconnected}/{len(active_sessions)} sessions",
    )


# =============================================================================
# DIAGNOSTICS & TELEMETRY
# =============================================================================


@router.get(
    "/diagnostic/devices/{username}",
    summary="Get User Device History",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_device_history(
    username: str,
    session: deps.SessionDep,
) -> StandardJSONResponse:
    """Get history of unique devices (MACs) used by the user."""
    from sqlalchemy import text as sa_text

    # Get unique MACs and last seen from RadAcct
    stmt = sa_text("""
        SELECT
            callingstationid as mac,
            MAX(acctstarttime) as last_seen,
            COUNT(*) as session_count
        FROM radacct
        WHERE username = :username
        GROUP BY callingstationid
        ORDER BY last_seen DESC
        LIMIT 10
    """)

    # [2026-05-12] Antigravity
    # CHANGE  : Enhanced device history endpoint to use classify_device() for full intelligence
    # REASON  : UI needs device_type and is_randomized to display proper icons and classify inventory
    # IMPACT  : RADIUS user forensics, hotspot device inventory
    # REF     : NOC-DEVICE-INTELLIGENCE-V2
    result = await session.execute(stmt, {"username": username})
    rows = result.fetchall()

    devices = []
    for row in rows:
        intel = await device_intelligence_service.classify_device(
            row.mac,
            db_session=session,
        )
        devices.append(
            {
                "mac": row.mac,
                "vendor": intel["vendor"],
                "hostname": intel["hostname"],
                "os": intel["os"],
                "device_type": intel["device_type"],
                "is_randomized": intel["is_randomized"],
                "icon": intel["icon"],
                "last_seen": row.last_seen.isoformat() if row.last_seen else None,
                "session_count": row.session_count,
            },
        )

    return StandardJSONResponse(content=devices)


@router.post(
    "/sessions/bandwidth",
    summary="Change Session Bandwidth (CoA)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def change_session_bandwidth(
    *,
    session: deps.SessionDep,
    request: ChangeBandwidthRequest,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict[str, str]:
    """Send CoA-Request to update bandwidth limits dynamically.

    Supports: MikroTik, Ubiquiti, Chillispot
    """
    # Audit logging
    await audit_service.log_action(
        session,
        action="radius.coa.bandwidth",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="RadiusSession",
        entity_id=request.username,
        ip_address=request_context.get("client_ip"),
        details={
            "nas_ip": request.nas_ip,
            "down": request.max_down_kbps,
            "up": request.max_up_kbps,
        },
    )

    # Resolve Secret
    nas_secret = request.nas_secret
    if not nas_secret:
        nas = await nas_service.get_by_any_ip(session, ip_or_hostname=request.nas_ip)
        if not nas or not nas.secret:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="NAS not found or no secret configured",
            )
        nas_secret = SecretStr(nas.secret)

    success = await radius_coa_service.change_bandwidth(
        nas_ip=request.nas_ip,
        secret=nas_secret,
        username=request.username,
        max_down_kbps=request.max_down_kbps,
        max_up_kbps=request.max_up_kbps,
        vendor=request.vendor,
        session=session,
    )

    if success:
        return StandardJSONResponse(
            content={"engine": "go"},
            message="Bandwidth update requested",
        )

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Failed to send CoA request",
    )


@router.get(
    "/sessions/coa-logs",
    summary="Get CoA Audit Logs",
    dependencies=[Depends(deps.PermissionChecker(Permission.AUDIT_READ))],
)
async def get_coa_logs(
    session: deps.SessionDep,
    username: str | None = None,
    year: int | None = None,
    month: int | None = None,
    limit: int = 50,
) -> StandardJSONResponse:
    """Retrieve audit history of CoA requests (Disconnect/Change Bandwidth)."""
    stmt = select(CoAAudit).order_by(CoAAudit.created_at.desc())

    if username:
        stmt = stmt.where(func.lower(CoAAudit.username) == func.lower(username))

    # [2026-05-10] Antigravity: Added temporal filtering for NOC forensics
    if year:
        stmt = stmt.where(func.extract("year", CoAAudit.created_at) == year)
    if month:
        stmt = stmt.where(func.extract("month", CoAAudit.created_at) == month)

    stmt = stmt.limit(limit)
    logs = (await session.execute(stmt)).scalars().all()
    # [FIX] Enhanced logging for forensic visibility
    log_content = [log.model_dump() for log in logs]
    logger.info(
        "radius.coa.get_logs",
        username=username,
        count=len(logs),
        first_id=log_content[0].get("id") if logs else None,
    )
    return StandardJSONResponse(content=log_content)


@router.get(
    "/sessions/coa-metrics",
    summary="Get CoA Performance Metrics",
    dependencies=[Depends(deps.PermissionChecker(Permission.AUDIT_READ))],
)
async def get_coa_metrics(
    session: deps.SessionDep,
    hours: int = 24,
) -> StandardJSONResponse:
    """Calculate CoA success rates and average latency from audit logs."""
    since = datetime.now(UTC) - timedelta(hours=hours)

    # Total count and Success/Failure count
    stmt = select(
        func.count(CoAAudit.id).label("total"),
        func.sum(case((CoAAudit.status == "success", 1), else_=0)).label("success"),
        func.sum(case((CoAAudit.status == "failed", 1), else_=0)).label("failed"),
        func.avg(CoAAudit.latency_ms).label("avg_latency"),
    ).where(CoAAudit.created_at >= since)

    result = (await session.execute(stmt)).one()

    # Handle None from empty results
    total = int(result.total or 0)
    success = int(result.success or 0)
    failed = int(result.failed or 0)
    avg_latency = float(result.avg_latency or 0)

    metrics = {
        "total": total,
        "success_rate": (success / total * 100) if total > 0 else 0,
        "avg_latency_ms": avg_latency,
        "failure_count": failed,
        "period_hours": hours,
    }

    return StandardJSONResponse(content=metrics)


# =============================================================================
# QUOTA MANAGEMENT
# =============================================================================


@router.post(
    "/quotas/enforce",
    summary="Trigger Quota Enforcement",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def enforce_quotas(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    request_context: deps.RequestContextDep,
) -> dict:
    """Manually trigger quota enforcement.
    Checks active users against 'Usage-Time-Daily' and 'Usage-Data-Monthly' policies.
    """
    from app.domains.radius.services.quota_service import quota_service

    stats = await quota_service.enforce_quotas(session)

    # Audit
    await audit_service.log_action(
        session,
        action="radius.quota.enforce_manual",
        user_id=current_user.id,
        username=current_user.username,
        entity_type="Quota",
        entity_id="enforce",
        ip_address=request_context.get("client_ip"),
        details=stats,
    )

    return StandardJSONResponse(content=stats)


@router.get(
    "/quotas/{username}",
    summary="Get User Quota Usage",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_quota_usage(
    username: str,
    session: deps.SessionDep,
) -> dict[str, int]:
    """Get current usage metrics for a user (Time/Data for Day/Month)."""
    from app.domains.radius.services.quota_service import quota_service

    return await quota_service.get_usage_metrics(session, username)


# =============================================================================


@router.get(
    "/users/{username}/usage",
    summary="Get User Usage Summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_user_usage(
    username: str,
    session: deps.SessionDep,
    days: Annotated[int, Query(ge=1, le=365)] = 30,
) -> UsageSummary:
    """Get user bandwidth usage summary for specified period.

    [OPTIMIZATION]: Uses Materialized Views via radius_service.
    """
    start_date = datetime.now(UTC) - timedelta(days=days)
    end_date = datetime.now(UTC)

    # Use the optimized service method which uses Materialized Views
    usage_data = await radius_service.get_user_usage_total(
        session,
        username=username,
        start=start_date,
        end=end_date,
    )

    # Fetch metadata for full name
    meta = await radius_service.get_user_details(session, username)

    return UsageSummary(
        username=username,
        full_name=meta.full_name if meta else None,
        total_bytes_in=usage_data["bytes_in"],
        total_bytes_out=usage_data["bytes_out"],
        total_sessions=usage_data["total_sessions"],
        total_duration_seconds=usage_data["total_duration_seconds"],
    )


# =============================================================================
# STATS ENDPOINT (WITH REDIS CACHE)
# =============================================================================


@router.get(
    "/stats",
    summary="Get RADIUS Statistics",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_radius_stats(
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Get aggregated RADIUS statistics for dashboard.

    Returns:
    - total_users: Number of RADIUS users (Cleartext-Password entries)
    - active_sessions: Current active sessions (no acctstoptime)
    - total_bandwidth_today: Sum of upload+download for today (bytes)

    [OPTIMIZATION]: Redis cached with 60s TTL to reduce DB load.

    """
    from app.core.cache import cache

    # Try cache first (TTL: 60s)
    cache_key = "radius:stats:dashboard"
    if cache.redis:
        try:
            cached = await cache.redis.get(cache_key)
            if cached:
                return dict(json.loads(cached))
        except Exception as e:
            logger.debug("Redis cache read failed", error=str(e))  # Non-critical

    # Fetch from DB
    stats = await radius_service.get_radius_stats(session)

    # Cache result
    if cache.redis:
        try:
            await cache.redis.setex(cache_key, 60, json.dumps(stats))  # 60s TTL
        except Exception as e:
            logger.debug("Redis cache write failed", error=str(e))  # Non-critical

    return stats


@router.post(
    "/quotas/reconcile-stale",
    summary="Reconcile Stale Sessions",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def reconcile_stale_sessions(
    session: deps.SessionDep,
    threshold_minutes: int = 60,
) -> StandardJSONResponse:
    """Close 'ghost' sessions that haven't updated for a given period."""
    from app.domains.radius.services.quota_service import quota_service

    count = await quota_service.reconcile_stale_sessions(session, threshold_minutes)
    return StandardJSONResponse(
        message=f"Cleaned up {count} stale sessions",
        data={"count": count},
    )


@router.get(
    "/stats/usage",
    summary="Get Network-Wide Usage Trends",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
@router.get(
    "/stats/network/trends",
    summary="Get Network-Wide Usage Trends (Legacy/Frontend Alias)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_network_usage_trends(
    session: deps.SessionDep,
    granularity: UsageGranularity = "day",
    limit: int = 30,
    nas_ip: str | None = None,
    groupname: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> StandardJSONResponse:
    """Get network-wide or filtered usage trends for charts."""
    data = await radius_service.get_network_usage_stats(
        session,
        granularity=granularity,
        limit=limit,
        nas_ip=nas_ip,
        groupname=groupname,
        start_date=start_date,
        end_date=end_date,
    )
    return StandardJSONResponse(content=data)


@router.get(
    "/stats/top-consumers",
    summary="Get Top Bandwidth Consumers",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_top_consumers(
    session: deps.SessionDep,
    category: Literal["user", "nas", "group"] = "user",
    limit: int = 10,
    days: int = 7,
) -> StandardJSONResponse:
    """Get top bandwidth consumers (Users, NAS, or Groups)."""
    data = await radius_service.get_top_consumers(
        session,
        category=category,
        limit=limit,
        days=days,
    )
    return StandardJSONResponse(content=data)


@router.get(
    "/nas/{nas_id}/analytics",
    summary="Get Detailed NAS Analytics",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_analytics(
    nas_id: int,
    session: deps.SessionDep,
) -> StandardJSONResponse:
    """Get granular analytics for a specific NAS device."""
    data = await radius_service.get_nas_analytics(session, nas_id=nas_id)
    if not data:
        raise HTTPException(status_code=404, detail="NAS not found")
    return StandardJSONResponse(content=data)


@router.get(
    "/profiles/{name}/analytics",
    summary="Get Detailed Profile Analytics",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_profile_analytics(
    name: str,
    session: deps.SessionDep,
) -> StandardJSONResponse:
    """Get granular analytics for a specific RADIUS profile (group)."""
    # Simple aggregation for profile
    stmt = (
        select(
            func.count(distinct(RadUserGroup.username)).label("users"),
            func.sum(RadAcct.acctinputoctets).label("upload"),
            func.sum(RadAcct.acctoutputoctets).label("download"),
            func.count(RadAcct.acctsessionid).label("sessions"),
        )
        .join(RadUserGroup, RadUserGroup.username == RadAcct.username)
        .where(RadUserGroup.groupname == name)
    )

    res = await session.execute(stmt)
    row = res.one()

    return StandardJSONResponse(
        content={
            "profile_name": name,
            "active_users": int(row.users or 0),
            "total_sessions": int(row.sessions or 0),
            "total_bytes": int((row.upload or 0) + (row.download or 0)),
        },
    )


@router.get(
    "/stats/failed-logins",
    summary="Get Recent Failed Logins",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_recent_failed_logins(
    session: deps.SessionDep,
    limit: int = 50,
) -> StandardJSONResponse:
    """Get list of recent failed RADIUS login attempts."""
    data = await radius_service.get_failed_logins(session, limit=limit)
    return StandardJSONResponse(content=data)


@router.get(
    "/admin/sessions/summary",
    summary="Get Admin Session Summary",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_admin_sessions_summary(
    session: deps.SessionDep,
) -> dict[str, Any]:
    """Get summary of active administrative sessions (Admin Realm)."""
    # Count active sessions in admin realm
    stmt = (
        select(func.count())
        .select_from(RadAcct)
        .where(RadAcct.realm == "admin", RadAcct.acctstoptime.is_(None))
    )
    result = await session.execute(stmt)
    total_active = result.scalar() or 0

    # Simple history (mocked for now, in prod fetch from timeseries)
    history = [0, 1, 1, 2, 1, 2, 2, 1, total_active]

    return {
        "total_active": total_active,
        "history": history,
        "trend_percentage": 5.0 if total_active > 0 else 0,
        "peak_today": max(history),
    }


# =============================================================================
# ADMIN RADIUS ACCOUNTING (Keycloak Integrated)
# =============================================================================


@router.post(
    "/admin-accounting",
    summary="Process RADIUS Accounting for Admin Devices",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def process_admin_accounting(
    payload: AdminAccountingRequest,
    session: deps.SessionDep,
) -> None:
    """Endpoint for FreeRADIUS rlm_rest to push admin accounting data.

    This endpoint records management sessions (Mikrotik, Switche, etc)
    into the radacct table with the 'admin' realm tag.
    """
    logger.info(
        "radius.admin_accounting.receive",
        username=payload.username,
        nas=payload.nas_ip,
    )

    # [ENTERPRISE] Check if session exists to update stop time
    stmt = select(RadAcct).where(RadAcct.acctuniqueid == payload.acct_unique_id)
    result = await session.execute(stmt)
    acct = result.scalar_one_or_none()

    now = datetime.now(UTC)

    if not acct:
        # Create new record (Start or Alive)
        acct = RadAcct(
            acctsessionid=payload.acct_session_id,
            acctuniqueid=payload.acct_unique_id,
            username=payload.username,
            nasipaddress=payload.nas_ip,
            nas_name=payload.nas_name,
            nasportid=payload.nas_port_id,
            nasporttype=payload.nas_port_type,
            callingstationid=payload.calling_station_id or "",
            calledstationid=payload.called_station_id or "",
            realm="admin",
            acctstarttime=now,
            acctupdatetime=now,
        )
        session.add(acct)
    else:
        # Update existing record
        acct.acctupdatetime = now
        acct.acctinputoctets = payload.acct_input_octets
        acct.acctoutputoctets = payload.acct_output_octets
        acct.acctsessiontime = payload.acct_session_time

        if payload.acct_status_type == "Stop":
            acct.acctstoptime = now

    try:
        await session.commit()
    except Exception:
        await session.rollback()
        logger.exception(
            "radius.admin_accounting.commit_failed",
            session_id=payload.acct_unique_id,
        )
        raise

    return None


# -----------------------------------------------------------------------------
# ACCOUNTING & AUTH LOGS (NOC DASHBOARD)
# -----------------------------------------------------------------------------


@router.get(
    "/accounting",
    response_model=RadiusAccountingListResponse,
    summary="List RADIUS accounting records",
)
@router.get(
    "/accounting/",
    response_model=RadiusAccountingListResponse,
    include_in_schema=False,
)
async def list_radius_accounting(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    nas_ip: Annotated[str | None, Query(description="Filter by NAS IP")] = None,
    username: Annotated[str | None, Query(description="Filter by Username")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> RadiusAccountingListResponse:
    """Get paginated accounting records for session monitoring."""
    items, total = await radius_service.get_accounting_records(
        session,
        nas_ip=nas_ip,
        username=username,
        limit=limit,
        offset=offset,
    )

    return RadiusAccountingListResponse(
        meta=RadiusPaginationMeta(
            total=total,
            limit=limit,
            offset=offset,
            has_next=(offset + limit) < total,
            has_prev=offset > 0,
        ),
        items=items,
    )


@router.get(
    "/auth-logs",
    response_model=RadiusAuthLogListResponse,
    summary="List RADIUS authentication logs",
)
@router.get(
    "/auth-logs/",
    response_model=RadiusAuthLogListResponse,
    include_in_schema=False,
)
async def list_radius_auth_logs(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    username: Annotated[str | None, Query(description="Filter by Username")] = None,
    reply: Annotated[str | None, Query(description="Filter by Auth Result")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> RadiusAuthLogListResponse:
    """Get paginated authentication logs (Accept/Reject)."""
    items, total = await radius_service.get_auth_logs(
        session,
        username=username,
        reply=reply,
        limit=limit,
        offset=offset,
    )

    return RadiusAuthLogListResponse(
        meta=RadiusPaginationMeta(
            total=total,
            limit=limit,
            offset=offset,
            has_next=(offset + limit) < total,
            has_prev=offset > 0,
        ),
        items=items,
    )


# ═══════════════════════════════════════════════════════════════════════════════
# NAS OUTAGE AUDIT & SLA ENDPOINTS (Phase 1)
# ═══════════════════════════════════════════════════════════════════════════════
# [2026-07-03] OpenCode
# CHANGE  : Phase 1 NAS Outage Audit endpoints.
# REASON  : Enable auditable downtime tracking, SLA calculation, service impact.
# REF     : Phase 1 — NAS Outage Audit & SLA

_sla_calculator = SlaCalculator()


# ── Outage Incidents ─────────────────────────────────────────────────────────

# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Express NAS outage route permission dependencies and query parameters with Annotated.
# REASON      : Ruff's FastAPI checks identified legacy default-value dependency declarations that obscured the route contract and could drift from typed dependency semantics.
# RISK        : A malformed annotation could change validation or RBAC dependency registration for outage-management routes.
# MITIGATION  : Keep the existing PermissionChecker instances and defaults unchanged; verify route import, focused auth tests, and OpenAPI registration.
# TESTING     : Targeted Ruff, mypy, backend import, outage route, and full affected test suites.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-0155
# ============================================================


@router.get("/nas/{nas_id}/outages", response_model=NasOutageIncidentListResponse)
async def list_nas_outages(
    nas_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> NasOutageIncidentListResponse:
    """List outage incidents for a specific NAS device."""
    from app.domains.observability.models.nas_outage_model import NasOutageIncident

    count_result = await session.execute(
        select(func.count(NasOutageIncident.id)).where(
            NasOutageIncident.nas_id == nas_id,
        ),
    )
    total = count_result.scalar()

    offset = (page - 1) * page_size
    result = await session.execute(
        select(NasOutageIncident)
        .where(NasOutageIncident.nas_id == nas_id)
        .order_by(NasOutageIncident.opened_at.desc())
        .offset(offset)
        .limit(page_size),
    )
    items = result.scalars().all()

    return NasOutageIncidentListResponse(
        items=[NasOutageIncidentRead.model_validate(i) for i in items],
        pagination=ObservabilityPaginationMeta(
            total=total,
            page=page,
            page_size=page_size,
            total_pages=max(1, (total + page_size - 1) // page_size),
        ),
    )


@router.get("/nas/{nas_id}/outages/current", response_model=NasOutageOpenResponse)
async def get_current_nas_outage(
    nas_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> NasOutageOpenResponse:
    """Get the current open outage (if any) for a NAS device."""
    from app.domains.observability.models.nas_outage_model import (
        NasOutageIncident,
        OutageStatus,
    )

    result = await session.execute(
        select(NasOutageIncident)
        .where(
            NasOutageIncident.nas_id == nas_id,
            NasOutageIncident.status.in_(
                [OutageStatus.OPEN, OutageStatus.ACKNOWLEDGED],
            ),
        )
        .order_by(NasOutageIncident.opened_at.desc())
        .limit(1),
    )
    incident = result.scalars().first()

    if not incident:
        return NasOutageOpenResponse(has_open_outage=False, outage=None)

    return NasOutageOpenResponse(
        has_open_outage=True,
        outage=NasOutageIncidentRead.model_validate(incident),
    )


# ── SLA ──────────────────────────────────────────────────────────────────────


# [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added bulk per-NAS SLA endpoint for NAS inventory table.
# REASON  : The table previously issued one SLA HTTP request per NAS row, which does not scale and delays SLA stabilization.
# IMPACT  : FastAPI radius router, frontend /radius/nas Outage/SLA data contract.
# REF     : NAS-SLA-BULK-2026-07-06
@router.get("/nas/sla/bulk", response_model=list[NasSlaResponse])
async def get_nas_sla_bulk(
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
    nas_ids: Annotated[list[int] | None, Query()] = None,
) -> list[NasSlaResponse]:
    """Get per-NAS SLA summaries for all requested NAS devices in one request."""
    stmt = select(Nas.id, Nas.nasname).where(Nas.is_deleted.is_(False))
    if nas_ids:
        stmt = stmt.where(Nas.id.in_(nas_ids))
    result = await session.execute(stmt.order_by(Nas.id.asc()))
    nas_rows = [(int(row.id), str(row.nasname)) for row in result.all()]
    return await _sla_calculator.get_bulk_nas_sla(nas_rows, session)


@router.get("/nas/{nas_id}/sla", response_model=NasSlaResponse)
# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Reject SLA requests for absent or soft-deleted NAS records.
# REASON      : The endpoint fabricated a successful SLA response for entities outside the NAS registry contract.
# RISK        : Consumers relying on the undocumented synthetic response now receive 404.
# MITIGATION  : Restore the prior source hunk before deployment only if a verified consumer requires migration.
# TESTING     : Focused router contract verifies registry filtering and calculator suppression.
# APPROVAL    : Pending repository review; no deployment authorized.
# REF         : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-21
# ============================================================
async def get_nas_sla(
    nas_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> NasSlaResponse:
    """Get SLA summary (24h, 7d, 30d) for a NAS device."""
    from app.domains.radius.models import Nas

    nas_result = await session.execute(
        select(Nas).where(Nas.id == nas_id, Nas.is_deleted.is_(False)),
    )
    nas = nas_result.scalars().first()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    sla = await _sla_calculator.get_nas_sla(nas_id, nas.nasname, session)
    return sla


@router.get("/nas/outages/summary", response_model=NasSlaSummaryResponse)
async def get_nas_sla_summary(
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> NasSlaSummaryResponse:
    """Get aggregated SLA summary across all NAS devices."""
    summary = await _sla_calculator.get_overall_summary(session)
    return NasSlaSummaryResponse(**summary)


# ── Service Impact ───────────────────────────────────────────────────────────


@router.get(
    "/nas/{nas_id}/service-impact",
    response_model=list[NasOutageServiceImpactRead],
)
async def get_nas_service_impact(
    nas_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> list[NasOutageServiceImpactRead]:
    """Get service impact records for outages on a NAS device."""
    from app.domains.observability.models.nas_outage_model import (
        NasOutageIncident,
        NasOutageServiceImpact,
        ServiceCatalog,
    )

    result = await session.execute(
        select(NasOutageServiceImpact)
        .join(
            NasOutageIncident,
            NasOutageServiceImpact.outage_id == NasOutageIncident.id,
        )
        .where(NasOutageIncident.nas_id == nas_id)
        .order_by(NasOutageServiceImpact.started_at.desc())
        .limit(50),
    )
    impacts = result.scalars().all()

    enriched = []
    for imp in impacts:
        svc = await session.get(ServiceCatalog, imp.service_id)
        enriched.append(
            NasOutageServiceImpactRead(
                id=imp.id,
                outage_id=imp.outage_id,
                service_id=imp.service_id,
                service_name=svc.name if svc else None,
                impact_level=imp.impact_level,
                started_at=imp.started_at,
                ended_at=imp.ended_at,
                duration_seconds=imp.duration_seconds,
            ),
        )

    return enriched


# ── Manual Actions (Acknowledge / Resolve / Override / Annotate) ────────────


@router.post(
    "/nas/outages/{outage_id}/acknowledge",
    response_model=NasOutageIncidentRead,
)
async def acknowledge_nas_outage(
    outage_id: int,
    body: NasOutageAcknowledgeRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> NasOutageIncidentRead:
    """Acknowledge an open outage incident."""
    username = current_user.username if current_user else "admin"
    incident = await nas_outage_service.incident_manager.acknowledge_incident(
        outage_id,
        body.annotation,
        username,
        session,
    )
    if not incident:
        raise HTTPException(status_code=404, detail="Outage incident not found")
    return NasOutageIncidentRead.model_validate(incident)


@router.post("/nas/outages/{outage_id}/resolve", response_model=NasOutageIncidentRead)
async def resolve_nas_outage(
    outage_id: int,
    body: NasOutageResolveRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> NasOutageIncidentRead:
    """Manually resolve an outage incident."""
    username = current_user.username if current_user else "admin"
    incident = await nas_outage_service.incident_manager.resolve_incident(
        outage_id,
        body.annotation,
        username,
        estimated_cause=body.estimated_cause,
        cause_confidence=body.cause_confidence,
        session=session,
    )
    if not incident:
        raise HTTPException(status_code=404, detail="Outage incident not found")
    return NasOutageIncidentRead.model_validate(incident)


@router.post("/nas/outages/{outage_id}/override", response_model=NasOutageIncidentRead)
async def override_nas_outage_field(
    outage_id: int,
    body: NasOutageOverrideRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> NasOutageIncidentRead:
    """Override estimated cause or severity on an outage."""
    username = current_user.username if current_user else "admin"
    incident = await nas_outage_service.incident_manager.override_field(
        outage_id,
        body.field,
        body.new_value,
        body.annotation,
        username,
        session,
    )
    if not incident:
        raise HTTPException(status_code=404, detail="Outage incident not found")
    return NasOutageIncidentRead.model_validate(incident)


@router.post(
    "/nas/outages/{outage_id}/annotate",
    response_model=NasOutageAnnotationRead,
)
async def annotate_nas_outage(
    outage_id: int,
    body: NasOutageAnnotateRequest,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> NasOutageAnnotationRead:
    """Add a free-form annotation to an outage incident."""
    username = current_user.username if current_user else "admin"
    ann = await nas_outage_service.incident_manager.add_annotation(
        outage_id,
        body.annotation,
        username,
        session,
    )
    if not ann:
        raise HTTPException(status_code=404, detail="Outage incident not found")
    return NasOutageAnnotationRead.model_validate(ann)


@router.get(
    "/nas/outages/{outage_id}/annotations",
    response_model=list[NasOutageAnnotationRead],
)
async def list_nas_outage_annotations(
    outage_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> list[NasOutageAnnotationRead]:
    """List all annotations for an outage incident."""
    from app.domains.observability.models.nas_outage_model import NasOutageAnnotation

    result = await session.execute(
        select(NasOutageAnnotation)
        .where(NasOutageAnnotation.outage_id == outage_id)
        .order_by(NasOutageAnnotation.created_at.desc()),
    )
    annotations = result.scalars().all()
    return [NasOutageAnnotationRead.model_validate(a) for a in annotations]


# ── Manual Trigger ───────────────────────────────────────────────────────────


@router.post("/nas/outages/trigger-cycle")
async def trigger_outage_detection_cycle(
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> dict:
    """Manually trigger a single outage detection cycle."""
    summary = await run_outage_detection_cycle()
    return {"status": "completed", "summary": summary}


# ── Service Catalog Management ──────────────────────────────────────────────


@router.get("/services", response_model=list[ServiceCatalogRead])
async def list_services(
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> list[ServiceCatalogRead]:
    """List all services in the service catalog."""
    from app.domains.observability.models.nas_outage_model import ServiceCatalog

    result = await session.execute(select(ServiceCatalog).order_by(ServiceCatalog.name))
    services = result.scalars().all()
    return [ServiceCatalogRead.model_validate(s) for s in services]


@router.post("/services", response_model=ServiceCatalogRead, status_code=201)
async def create_service(
    body: ServiceCatalogCreate,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> ServiceCatalogRead:
    """Create a new service in the service catalog."""
    from app.domains.observability.models.nas_outage_model import ServiceCatalog

    service = ServiceCatalog(**body.model_dump(exclude_unset=True))
    session.add(service)
    await session.commit()
    await session.refresh(service)
    return ServiceCatalogRead.model_validate(service)


@router.patch("/services/{service_id}", response_model=ServiceCatalogRead)
async def update_service(
    service_id: int,
    body: ServiceCatalogUpdate,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> ServiceCatalogRead:
    """Update a service in the service catalog."""
    from app.domains.observability.models.nas_outage_model import ServiceCatalog

    service = await session.get(ServiceCatalog, service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")

    update_data = body.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(service, key, value)

    session.add(service)
    await session.commit()
    await session.refresh(service)
    return ServiceCatalogRead.model_validate(service)


@router.delete("/services/{service_id}", status_code=204)
async def delete_service(
    service_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> None:
    """Delete a service from the service catalog."""
    from app.domains.observability.models.nas_outage_model import ServiceCatalog

    service = await session.get(ServiceCatalog, service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Service not found")
    await session.delete(service)
    await session.commit()


# ── Service-NAS Dependencies ─────────────────────────────────────────────────


@router.post(
    "/services/{service_id}/dependencies",
    response_model=ServiceNasDependencyRead,
    status_code=201,
)
async def add_service_nas_dependency(
    service_id: int,
    body: ServiceNasDependencyCreate,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> ServiceNasDependencyRead:
    """Add a NAS dependency to a service."""
    from app.domains.observability.models.nas_outage_model import ServiceNasDependency

    body.service_id = service_id
    dep = ServiceNasDependency(**body.model_dump(exclude_unset=True))
    session.add(dep)
    await session.commit()
    await session.refresh(dep)
    return ServiceNasDependencyRead.model_validate(dep)


@router.delete("/services/{service_id}/dependencies/{dep_id}", status_code=204)
async def remove_service_nas_dependency(
    service_id: int,
    dep_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_WRITE)),
    ],
) -> None:
    """Remove a NAS dependency from a service."""
    from app.domains.observability.models.nas_outage_model import ServiceNasDependency

    dep = await session.get(ServiceNasDependency, dep_id)
    if not dep or dep.service_id != service_id:
        raise HTTPException(status_code=404, detail="Dependency not found")
    await session.delete(dep)
    await session.commit()


# ── Service Status ──────────────────────────────────────────────────────────


@router.get("/services/{service_id}/status", response_model=NasServiceStatusResponse)
async def get_service_status(
    service_id: int,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
) -> NasServiceStatusResponse:
    """Get current status of a service based on its NAS dependencies."""
    status = await nas_outage_service.impact_mapper.get_service_status(
        service_id,
        session,
    )
    if not status:
        raise HTTPException(status_code=404, detail="Service not found")
    return NasServiceStatusResponse(**status)


# ── Status Events (Debug) ───────────────────────────────────────────────────


@router.get("/nas/outages/events")
async def get_nas_status_events(
    session: deps.SessionDep,
    _: deps.CurrentUserDep,
    __: Annotated[
        deps.PermissionChecker,
        Depends(deps.PermissionChecker(Permission.RADIUS_READ)),
    ],
    nas_id: Annotated[int | None, Query()] = None,
    signal_source: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=1000)] = 100,
) -> list:
    """Get raw status events (transition ledger) for debugging."""
    from app.domains.observability.models.nas_outage_model import NasStatusEvent

    query = (
        select(NasStatusEvent).order_by(NasStatusEvent.observed_at.desc()).limit(limit)
    )
    if nas_id:
        query = query.where(NasStatusEvent.nas_id == nas_id)
    if signal_source:
        query = query.where(NasStatusEvent.signal_source == signal_source)

    result = await session.execute(query)
    events = result.scalars().all()
    return [
        {
            "id": e.id,
            "nas_id": e.nas_id,
            "signal_source": e.signal_source,
            "previous_state": e.previous_state,
            "new_state": e.new_state,
            "observed_at": e.observed_at.isoformat() if e.observed_at else None,
            "reason_code": e.reason_code,
            "confidence": e.confidence,
        }
        for e in events
    ]
