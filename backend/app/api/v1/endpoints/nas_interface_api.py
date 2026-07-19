"""[2026-05-13] engineer@sistem.id
CHANGE  : Add API endpoints for NAS port-level monitoring
REASON  : Enable per-port/VLAN monitoring with throughput, bandwidth, error tracking
IMPACT  : NAS management UI, Rust SNMP poller, telemetry pipeline
REF     : NAS-PERF-OPTIMIZATION
"""

import csv
import io
import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import Integer, and_, bindparam, select, text
from structlog import get_logger

from app.api import deps
from app.api.deps import SessionDep
from app.api.v1.endpoints.rust_proxy import proxy_request
from app.core.cache import cache
from app.core.config import settings
from app.domains.identity.models.auth_types_model import Permission
from app.domains.radius.models.nas_interface import (
    DiscoveredNasInterface,
    NasInterfaceDiscoveryResult,
    NasInterfaceMonitoring,
    NasInterfaceMonitoringCreate,
    NasInterfaceMonitoringRead,
    NasInterfaceMonitoringUpdate,
    NasInterfaceMonthlyStats,
    NasInterfaceMonthlyStatsRead,
    NasPortStatsResponse,
    PortAnalyticsDataPoint,
    PortAnalyticsResponse,
    PortMetricMeta,
    PortMetrics,
)
from app.domains.radius.models.radius_models import Nas
from app.domains.radius.services.nas_freshness_policy import get_freshness_policy
from app.domains.radius.services.nas_interface_audit_service import (
    refresh_monthly_interface_stats,
)

router = APIRouter()

read_router = APIRouter()
logger = get_logger("api.nas_interface")

# [2026-06-01] Codex
# CHANGE  : Added bounded NAS interface analytics presets and explicit sample-state helpers.
# REASON  : Port analytics should reject arbitrary expensive interval/window pairs, and port stats must distinguish fresh, stale, and missing telemetry.
# IMPACT  : NAS interface endpoint validation, query cost, and response accuracy.
# REF     : docs/architecture/inter_service_contracts.md
ALLOWED_PORT_ANALYTICS_PRESETS: dict[tuple[str, str], tuple[str, str]] = {
    ("5m", "24 hours"): ("5m", "24 hours"),
    ("15m", "24 hours"): ("15m", "24 hours"),
    ("1h", "24 hours"): ("1h", "24 hours"),
    ("15m", "7 days"): ("15m", "7 days"),
    ("1h", "7 days"): ("1h", "7 days"),
    ("6h", "7 days"): ("6h", "7 days"),
    ("1h", "30 days"): ("1h", "30 days"),
    ("6h", "30 days"): ("6h", "30 days"),
    ("1d", "30 days"): ("1d", "30 days"),
    ("1d", "365 days"): ("1d", "365 days"),
}

# [2026-07-17] OpenCode
# CHANGE  : Bound the TimescaleDB telemetry fallback by age and result count.
# REASON  : Redis misses must not scan unbounded historical telemetry for a live view.
# IMPACT  : NAS port statistics latency, database load, and stale-sample behavior.
# REF     : ADR-001-nas-read-model-v2-daily-ledger
TELEMETRY_FALLBACK_LOOKBACK = timedelta(hours=24)
TELEMETRY_FALLBACK_MAX_ROWS = 1_000


def _derive_sample_state(
    observed_at: datetime | None,
    freshness_window_hours: int,
) -> tuple[Literal["fresh", "stale", "no_sample"], str | None]:
    """Delegate to centralized freshness policy.

    The freshness_window_hours parameter is mapped to the 'timescaledb_fallback'
    channel (15 min) for backward compatibility. For Redis live data, callers
    should use policy.derive_state() directly with the appropriate channel.
    """
    policy = get_freshness_policy()
    # Map hours-based callers to timescaledb_fallback channel
    return policy.derive_state(observed_at, "timescaledb_fallback")


def _validate_port_analytics_preset(interval: str, window: str) -> tuple[str, str]:
    normalized_interval = interval.strip().lower()
    normalized_window = window.strip().lower()
    preset = ALLOWED_PORT_ANALYTICS_PRESETS.get(
        (normalized_interval, normalized_window)
    )
    if preset is None:
        allowed_examples = ", ".join(
            f"{item_interval}/{item_window}"
            for item_interval, item_window in ALLOWED_PORT_ANALYTICS_PRESETS.values()
        )
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported NAS port analytics preset. Allowed presets: {allowed_examples}",
        )
    return preset


def _parse_interface_metric_payload(raw_value: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(raw_value)
    except json.JSONDecodeError:
        return None
    if not isinstance(parsed, dict):
        return None
    return parsed


def _build_telemetry_fallback_query():
    """Build the bounded latest-sample query used when Redis has misses."""
    return text("""
        SELECT DISTINCT ON (interface_index)
            interface_index,
            throughput_in_bps,
            throughput_out_bps,
            errors_in,
            errors_out,
            discards_in,
            discards_out,
            bandwidth_utilization_pct,
            error_rate_in_pct,
            error_rate_out_pct,
            discard_rate_in_pct,
            discard_rate_out_pct,
            timestamp
        FROM nas_interface_telemetry
        WHERE nas_id = :nas_id
          AND interface_index IN :indices
          AND timestamp >= :fallback_since
        ORDER BY interface_index, timestamp DESC
        LIMIT :fallback_limit
    """).bindparams(
        bindparam("indices", expanding=True),
        bindparam("fallback_limit", type_=Integer),
    )


def _metric_from_redis_payload(
    interface: NasInterfaceMonitoring,
    payload: dict[str, Any],
    freshness_window_hours: int,
) -> PortMetrics | None:
    try:
        observed_at_raw = payload.get("observed_at")
        observed_at = (
            datetime.fromisoformat(observed_at_raw.replace("Z", "+00:00"))
            if isinstance(observed_at_raw, str) and observed_at_raw
            else None
        )
        sample_state = payload.get("sample_state")
        sample_reason = payload.get("sample_reason")
        if not sample_state:
            sample_state, sample_reason = _derive_sample_state(
                observed_at, freshness_window_hours
            )

        traffic_in_bps = payload.get("traffic_in_bps")
        traffic_out_bps = payload.get("traffic_out_bps")
        throughput_in_mbps = (
            float(traffic_in_bps) / 1_000_000 if traffic_in_bps is not None else None
        )
        throughput_out_mbps = (
            float(traffic_out_bps) / 1_000_000 if traffic_out_bps is not None else None
        )

        return PortMetrics(
            port_index=int(payload.get("index", interface.interface_index)),
            port_name=str(
                payload.get("name")
                or interface.interface_name
                or f"if-{interface.interface_index}"
            ),
            vlan_id=interface.vlan_id,
            enabled=interface.is_enabled,
            status=payload.get("status"),
            admin_status=payload.get("admin_status"),
            speed_bps=payload.get("speed_bps") or interface.if_speed_bps,
            throughput_in_mbps=throughput_in_mbps,
            throughput_out_mbps=throughput_out_mbps,
            errors_in=payload.get("errors_in"),
            errors_out=payload.get("errors_out"),
            discards_in=payload.get("discards_in"),
            discards_out=payload.get("discards_out"),
            bandwidth_utilization_pct=payload.get("bandwidth_utilization_pct"),
            error_rate_in_pct=payload.get("error_rate_in_pct"),
            error_rate_out_pct=payload.get("error_rate_out_pct"),
            discard_rate_in_pct=payload.get("discard_rate_in_pct"),
            discard_rate_out_pct=payload.get("discard_rate_out_pct"),
            timestamp=observed_at,
            sample_state=sample_state,
            sample_reason=sample_reason,
        )
    except TypeError:
        return None
    except ValueError:
        return None


# [2026-05-31] Codex
# CHANGE  : Align NAS interface endpoints with explicit RADIUS read/write permission checks.
# REASON  : Router-level scope guards alone are too coarse for a cross-service contract that persists monitors and exposes telemetry history.
# IMPACT  : Stabilizes frontend/backend authz semantics and keeps NAS interface APIs consistent with the rest of the RADIUS domain.
# REF     : docs/architecture/inter_service_contracts.md


@read_router.get(
    "/{nas_id}/interfaces",
    response_model=list[NasInterfaceMonitoringRead],
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_interfaces(
    nas_id: int,
    session: SessionDep,
    enabled_only: Annotated[
        bool, Query(description="Filter to enabled interfaces only")
    ] = False,
) -> Any:
    """Get all monitored interfaces for a NAS device."""
    # Verify NAS exists
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Query interfaces
    query = select(NasInterfaceMonitoring).where(
        NasInterfaceMonitoring.nas_id == nas_id
    )
    if enabled_only:
        query = query.where(NasInterfaceMonitoring.is_enabled == True)

    result = await session.execute(query)
    interfaces = result.scalars().all()

    return interfaces


@router.post(
    "/{nas_id}/interfaces",
    response_model=NasInterfaceMonitoringRead,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def create_interface_monitoring(
    nas_id: int,
    interface: NasInterfaceMonitoringCreate,
    session: SessionDep,
) -> Any:
    """Create new interface monitoring configuration for a NAS."""
    # Verify NAS exists
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Check for duplicate
    duplicate_check = await session.execute(
        select(NasInterfaceMonitoring).where(
            and_(
                NasInterfaceMonitoring.nas_id == nas_id,
                NasInterfaceMonitoring.interface_index == interface.interface_index,
                NasInterfaceMonitoring.vlan_id == interface.vlan_id,
            ),
        ),
    )
    if duplicate_check.scalar_one_or_none():
        raise HTTPException(
            status_code=400,
            detail="Interface monitoring configuration already exists for this NAS/interface/VLAN combination",
        )

    # Create new interface monitoring
    db_interface = NasInterfaceMonitoring(
        nas_id=nas_id,
        **interface.model_dump(),
    )
    session.add(db_interface)
    await session.commit()
    await session.refresh(db_interface)

    return db_interface


@router.put(
    "/interfaces/{interface_id}",
    response_model=NasInterfaceMonitoringRead,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def update_interface_monitoring(
    interface_id: int,
    interface_update: NasInterfaceMonitoringUpdate,
    session: SessionDep,
) -> Any:
    """Update interface monitoring configuration."""
    result = await session.execute(
        select(NasInterfaceMonitoring).where(NasInterfaceMonitoring.id == interface_id),
    )
    db_interface = result.scalar_one_or_none()

    if not db_interface:
        raise HTTPException(status_code=404, detail="Interface monitoring not found")

    # Update fields
    update_data = interface_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_interface, field, value)

    db_interface.updated_at = datetime.now(UTC)

    await session.commit()
    await session.refresh(db_interface)

    return db_interface


@router.delete(
    "/interfaces/{interface_id}",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def delete_interface_monitoring(
    interface_id: int,
    session: SessionDep,
) -> Any:
    """Delete interface monitoring configuration."""
    result = await session.execute(
        select(NasInterfaceMonitoring).where(NasInterfaceMonitoring.id == interface_id),
    )
    db_interface = result.scalar_one_or_none()

    if not db_interface:
        raise HTTPException(status_code=404, detail="Interface monitoring not found")

    await session.delete(db_interface)
    await session.commit()

    return {"message": "Interface monitoring deleted successfully"}


@read_router.get(
    "/{nas_id}/ports/stats",
    response_model=NasPortStatsResponse,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_nas_port_stats(
    nas_id: int,
    session: SessionDep,
    hours: Annotated[
        int,
        Query(
            ge=1,
            le=168,
            description="Freshness window in hours for classifying port samples",
        ),
    ] = 1,
) -> Any:
    """Get real-time port statistics for a NAS device.

    This endpoint prefers the Rust-owned Redis live snapshot for current values
    and falls back to the nas_interface_telemetry TimescaleDB hypertable when a
    live Redis sample is missing.
    """
    # Verify NAS exists
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Get enabled monitoring configurations
    monitoring_result = await session.execute(
        select(NasInterfaceMonitoring).where(
            and_(
                NasInterfaceMonitoring.nas_id == nas_id,
                NasInterfaceMonitoring.is_enabled == True,
            ),
        ),
    )
    interfaces = monitoring_result.scalars().all()

    if not interfaces:
        return NasPortStatsResponse(
            nas_id=nas_id,
            nas_name=nas.nasname,
            ports=[],
            total_throughput_mbps=0.0,
            total_errors=0,
            total_discards=0,
            timestamp=datetime.now(UTC),
        )

    interfaces_by_index = {
        interface.interface_index: interface for interface in interfaces
    }
    port_metrics: list[PortMetrics] = []
    total_throughput = 0.0
    total_errors = 0
    total_discards = 0
    redis_metrics: dict[int, PortMetrics] = {}

    if cache.redis:
        redis_key = f"cniap:nas:{{{nas_id}}}:interfaces"
        redis_payloads = await cache.hgetall(redis_key, db_index=settings.REDIS_DB)
        for raw_value in redis_payloads.values():
            parsed = _parse_interface_metric_payload(raw_value)
            if not parsed:
                continue
            try:
                port_index = int(parsed.get("index", 0))
            except TypeError:
                continue
            except ValueError:
                continue
            interface = interfaces_by_index.get(port_index)
            if not interface:
                continue
            metric = _metric_from_redis_payload(interface, parsed, hours)
            if metric:
                _rp = get_freshness_policy()
                _redis_state, _redis_reason = _rp.derive_state(metric.timestamp, "snmp")
                metric.metric_meta = PortMetricMeta(
                    source="redis_live",
                    observed_at=metric.timestamp,
                    state=_redis_state,
                    reason=_redis_reason,
                    quality="complete"
                    if metric.throughput_in_mbps is not None
                    or metric.throughput_out_mbps is not None
                    else "partial",
                    calculation_version="v1",
                )
                redis_metrics[port_index] = metric

    missing_iface_indices = [
        interface.interface_index
        for interface in interfaces
        if interface.interface_index not in redis_metrics
    ]
    tel_map: dict[int, Any] = {}
    if missing_iface_indices:
        # [2026-06-06] Codex
        # CHANGE  : Keep TimescaleDB as a fallback only for interfaces missing from the live Redis snapshot.
        # REASON  : Redis now owns the realtime live view, while TimescaleDB remains the historical source of truth.
        # IMPACT  : Backend port stats latency and DB pressure.
        # REF     : docs/architecture/inter_service_contracts.md
        # [2026-06-07] Codex - OPT-6
        # CHANGE  : Added 5s TTL Redis cache for the TimescaleDB fallback result.
        # REASON  : Fallback was hit 5799x/period (86ms mean = ~500s CPU on DEV). Multiple
        #          concurrent requests for the same NAS within 5s now share one TimescaleDB read.
        # IMPACT  : Backend port stats latency, DB pressure on nas_interface_telemetry hypertable.
        # REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
        fallback_cache_key = f"cniap:nas_tel_fb:{nas_id}"
        cached_payload = await cache.get(fallback_cache_key) if cache.redis else None
        if cached_payload:
            tel_map = {
                int(k): SimpleNamespace(
                    timestamp=datetime.fromisoformat(v["timestamp"])
                    if v.get("timestamp")
                    else None,
                    **{kk: vv for kk, vv in v.items() if kk != "timestamp"},
                )
                for k, v in cached_payload.items()
            }
        else:
            batch_query = _build_telemetry_fallback_query()

            telemetry_result = await session.execute(
                batch_query,
                {
                    "nas_id": nas_id,
                    "indices": tuple(missing_iface_indices),
                    "fallback_since": datetime.now(UTC) - TELEMETRY_FALLBACK_LOOKBACK,
                    "fallback_limit": TELEMETRY_FALLBACK_MAX_ROWS,
                },
            )
            telemetry_rows = telemetry_result.fetchall()
            tel_map = {row.interface_index: row for row in telemetry_rows}
            # [2026-06-07] OPT-6: cache the result for 5s
            if cache.redis and telemetry_rows:
                cache_payload = {
                    row.interface_index: {
                        **{k: v for k, v in row._asdict().items() if k != "timestamp"},
                        "timestamp": row.timestamp.isoformat()
                        if row.timestamp
                        else None,
                    }
                    for row in telemetry_rows
                }
                await cache.set(fallback_cache_key, cache_payload, ttl=5)

    for interface in interfaces:
        redis_metric = redis_metrics.get(interface.interface_index)
        if redis_metric:
            port_metrics.append(redis_metric)
            total_throughput += (redis_metric.throughput_in_mbps or 0.0) + (
                redis_metric.throughput_out_mbps or 0.0
            )
            total_errors += (redis_metric.errors_in or 0) + (
                redis_metric.errors_out or 0
            )
            total_discards += (redis_metric.discards_in or 0) + (
                redis_metric.discards_out or 0
            )
            continue

        row = tel_map.get(interface.interface_index)
        if row:
            sample_state, sample_reason = _derive_sample_state(row.timestamp, hours)
            throughput_in_mbps = (
                (row.throughput_in_bps / 1_000_000)
                if row.throughput_in_bps is not None
                else None
            )
            throughput_out_mbps = (
                (row.throughput_out_bps / 1_000_000)
                if row.throughput_out_bps is not None
                else None
            )

            metric = PortMetrics(
                port_index=interface.interface_index,
                port_name=interface.interface_name or f"if-{interface.interface_index}",
                vlan_id=interface.vlan_id,
                enabled=interface.is_enabled,
                speed_bps=interface.if_speed_bps,
                throughput_in_mbps=throughput_in_mbps,
                throughput_out_mbps=throughput_out_mbps,
                errors_in=row.errors_in,
                errors_out=row.errors_out,
                discards_in=row.discards_in,
                discards_out=row.discards_out,
                bandwidth_utilization_pct=row.bandwidth_utilization_pct,
                error_rate_in_pct=row.error_rate_in_pct,
                error_rate_out_pct=row.error_rate_out_pct,
                discard_rate_in_pct=row.discard_rate_in_pct,
                discard_rate_out_pct=row.discard_rate_out_pct,
                timestamp=row.timestamp,
                sample_state=sample_state,
                sample_reason=sample_reason,
                metric_meta=PortMetricMeta(
                    source="timescaledb_fallback",
                    observed_at=row.timestamp,
                    state=sample_state,
                    reason=sample_reason,
                    quality="partial",
                    calculation_version="v1",
                ),
            )

            port_metrics.append(metric)
            total_throughput += (throughput_in_mbps or 0.0) + (
                throughput_out_mbps or 0.0
            )
            total_errors += (row.errors_in or 0) + (row.errors_out or 0)
            total_discards += (row.discards_in or 0) + (row.discards_out or 0)
        else:
            metric = PortMetrics(
                port_index=interface.interface_index,
                port_name=interface.interface_name or f"if-{interface.interface_index}",
                vlan_id=interface.vlan_id,
                enabled=interface.is_enabled,
                speed_bps=interface.if_speed_bps,
                sample_state="no_sample",
                sample_reason="no_telemetry_sample",
                metric_meta=PortMetricMeta(
                    source="none",
                    state="no_sample",
                    reason="no_telemetry_sample",
                    quality="unavailable",
                    calculation_version="v1",
                ),
            )
            port_metrics.append(metric)

    # Derive overall sample state via centralized freshness policy
    _freshness_policy = get_freshness_policy()
    all_states = [p.sample_state for p in port_metrics if p.sample_state]
    overall_state = _freshness_policy.derive_overall_state(all_states)

    return NasPortStatsResponse(
        nas_id=nas_id,
        nas_name=nas.nasname,
        ports=port_metrics,
        total_throughput_mbps=round(total_throughput, 2),
        total_errors=total_errors,
        total_discards=total_discards,
        timestamp=datetime.now(UTC),
        overall_sample_state=overall_state,
        metric_calculation_version="v1",
    )


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Fixed NAS port analytics interval casts and enriched port stats with SNMP status metadata.
# REASON      : Monthly interface usage endpoint returned 500, and UI could mislabel fresh samples as operationally up.
# RISK        : Additive response fields and SQL cast changes affect the NAS detail interface contract.
# MITIGATION  : Revert this endpoint file if validation fails; existing auth and query presets are unchanged.
# TESTING     : py_compile, ruff, live /ports/stats and /ports/{idx}/analytics validation.
# APPROVAL    : pending reviewer
# REF         : NAS-DETAIL-INTERFACE-VALIDITY-2026-07-07
# ============================================================
# [2026-05-21] Codex
# CHANGE  : Replace discovery placeholder with Rust SNMP discovery persistence.
# REASON  : NAS interface monitoring config must be created from live Rust discovery
#           without mutating existing interface configuration on probe failure.
# IMPACT  : NAS interface API, Rust SNMP discovery endpoint, NAS detail UI.
# REF     : NAS-RUST-INTERFACE-DISCOVERY
@router.post(
    "/{nas_id}/interfaces/discover",
    response_model=NasInterfaceDiscoveryResult,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def discover_nas_interfaces(
    nas_id: int,
    session: SessionDep,
) -> NasInterfaceDiscoveryResult:
    """Discover NAS interfaces through Rust and persist newly discovered monitors."""
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # [2026-05-26] Codex
    # CHANGE  : Add structured logging around Rust SNMP discovery proxy calls.
    # REASON  : Interface discovery crosses backend/Rust boundaries and needs audit-ready failure context.
    # IMPACT  : NAS interface discovery observability without exposing SNMP credentials.
    # REF     : NAS-RUST-SNMP-STABILITY
    logger.info("nas_interface.discovery.request", nas_id=nas_id, nasname=nas.nasname)
    rust_result = await proxy_request(
        "POST",
        f"/api/v1/snmp/nas/{nas_id}/interfaces/discover",
    )
    discovered = [
        DiscoveredNasInterface.model_validate(item)
        for item in rust_result.get("interfaces", [])
        if isinstance(item, dict)
    ]

    existing_result = await session.execute(
        select(NasInterfaceMonitoring).where(NasInterfaceMonitoring.nas_id == nas_id),
    )
    existing_indices = {
        item.interface_index for item in existing_result.scalars().all()
    }
    created_count = 0
    skipped_count = 0

    for interface in discovered:
        if interface.interface_index in existing_indices:
            skipped_count += 1
            continue
        session.add(
            NasInterfaceMonitoring(
                nas_id=nas_id,
                interface_index=interface.interface_index,
                interface_name=interface.interface_name,
                interface_alias=interface.interface_alias,
                if_speed_bps=interface.if_speed_bps,
            ),
        )
        existing_indices.add(interface.interface_index)
        created_count += 1

    if created_count:
        await session.commit()

    logger.info(
        "nas_interface.discovery.complete",
        nas_id=nas_id,
        discovered=len(discovered),
        created_count=created_count,
        skipped_count=skipped_count,
        rust_error=rust_result.get("error"),
    )

    return NasInterfaceDiscoveryResult(
        nas_id=nas_id,
        nas_name=nas.nasname,
        discovered=discovered,
        created_count=created_count,
        skipped_count=skipped_count,
        timestamp=datetime.now(UTC),
        error=rust_result.get("error"),
    )


@read_router.get(
    "/{nas_id}/ports/{interface_index}/analytics",
    response_model=PortAnalyticsResponse,
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_port_analytics(
    nas_id: int,
    interface_index: int,
    session: SessionDep,
    interval: Annotated[
        str, Query(description="TimescaleDB time bucket interval (e.g. '1h', '1d')")
    ] = "1h",
    window: Annotated[
        str,
        Query(
            description="Historical time window SQL interval string (e.g. '24 hours', '30 days')"
        ),
    ] = "30 days",
) -> Any:
    """[DATE: 2026-05-13] [AUTHOR: Antigravity]
    CHANGE  : Add historical continuous aggregate analytics endpoint per interface.
    REASON  : Fulfill user requirement to track average throughput speeds (down/up) and calculate cumulative data usage transfer volumes per port over customizable time intervals (hourly/monthly).
    IMPACT  : Backend API endpoints, interface timeseries database querying.
    REF     : RULE-13-ANALYTICS
    """
    # Verify NAS exists
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Verify interface monitoring exists
    iface_result = await session.execute(
        select(NasInterfaceMonitoring).where(
            and_(
                NasInterfaceMonitoring.nas_id == nas_id,
                NasInterfaceMonitoring.interface_index == interface_index,
            ),
        ),
    )
    if not iface_result.scalar_one_or_none():
        raise HTTPException(
            status_code=404, detail="Interface monitoring configuration not found"
        )

    interval, window = _validate_port_analytics_preset(interval, window)

    # [2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Calculate interface usage from SNMP counter deltas instead of avg_bps multiplied by a full bucket.
    # REASON  : avg_bps * 86400 over-counts partial days; ifIn/ifOut counter deltas are the valid source for transferred bytes.
    # IMPACT  : NAS interface monthly ledger accuracy, backend analytics query, and UI totals.
    # REF     : NAS-DETAIL-INTERFACE-VALIDITY-2026-07-07
    interval_deltas = {
        "5m": timedelta(minutes=5),
        "15m": timedelta(minutes=15),
        "1h": timedelta(hours=1),
        "6h": timedelta(hours=6),
        "1d": timedelta(days=1),
        "24 hours": timedelta(hours=24),
        "7 days": timedelta(days=7),
        "30 days": timedelta(days=30),
        "365 days": timedelta(days=365),
    }
    interval_delta = interval_deltas[interval]
    window_delta = interval_deltas[window]
    analytics_query = text("""
        WITH ordered AS (
            SELECT
                timestamp,
                if_in_octets,
                if_out_octets,
                bandwidth_utilization_pct,
                LAG(timestamp) OVER (ORDER BY timestamp) AS previous_timestamp,
                LAG(if_in_octets) OVER (ORDER BY timestamp) AS previous_in_octets,
                LAG(if_out_octets) OVER (ORDER BY timestamp) AS previous_out_octets
            FROM nas_interface_telemetry
            WHERE nas_id = :nas_id
              AND interface_index = :iface_idx
              AND timestamp >= NOW() - CAST(:window_delta AS interval)
              AND if_in_octets IS NOT NULL
              AND if_out_octets IS NOT NULL
            ORDER BY timestamp ASC
        ), deltas AS (
            SELECT
                time_bucket(CAST(:interval_delta AS interval), timestamp) AS interval_bucket,
                CASE
                    WHEN previous_in_octets IS NOT NULL AND if_in_octets >= previous_in_octets
                    THEN if_in_octets - previous_in_octets
                    ELSE 0
                END AS bytes_in,
                CASE
                    WHEN previous_out_octets IS NOT NULL AND if_out_octets >= previous_out_octets
                    THEN if_out_octets - previous_out_octets
                    ELSE 0
                END AS bytes_out,
                GREATEST(EXTRACT(EPOCH FROM (timestamp - previous_timestamp)), 0) AS elapsed_seconds,
                bandwidth_utilization_pct
            FROM ordered
            WHERE previous_timestamp IS NOT NULL
        )
        SELECT
            interval_bucket,
            COALESCE(SUM(bytes_in), 0) AS total_bytes_in,
            COALESCE(SUM(bytes_out), 0) AS total_bytes_out,
            CASE WHEN COALESCE(SUM(elapsed_seconds), 0) > 0
                THEN COALESCE(SUM(bytes_in), 0) * 8.0 / SUM(elapsed_seconds)
                ELSE 0
            END AS avg_in_bps,
            CASE WHEN COALESCE(SUM(elapsed_seconds), 0) > 0
                THEN COALESCE(SUM(bytes_out), 0) * 8.0 / SUM(elapsed_seconds)
                ELSE 0
            END AS avg_out_bps,
            MAX(bandwidth_utilization_pct) AS peak_util
        FROM deltas
        GROUP BY interval_bucket
        ORDER BY interval_bucket ASC
    """)

    result = await session.execute(
        analytics_query,
        {
            "interval_delta": interval_delta,
            "window_delta": window_delta,
            "nas_id": nas_id,
            "iface_idx": interface_index,
        },
    )
    rows = result.fetchall()

    data_points = []
    sum_avg_in = 0.0
    sum_avg_out = 0.0
    sum_bytes_in = 0
    sum_bytes_out = 0

    for row in rows:
        avg_in_bps = float(row.avg_in_bps or 0.0)
        avg_out_bps = float(row.avg_out_bps or 0.0)
        peak_util = float(row.peak_util or 0.0)
        bytes_in = int(row.total_bytes_in or 0)
        bytes_out = int(row.total_bytes_out or 0)

        avg_in_mbps = avg_in_bps / 1_000_000
        avg_out_mbps = avg_out_bps / 1_000_000

        dp = PortAnalyticsDataPoint(
            timestamp=row.interval_bucket,
            avg_throughput_in_mbps=round(avg_in_mbps, 2),
            avg_throughput_out_mbps=round(avg_out_mbps, 2),
            total_bytes_in=bytes_in,
            total_bytes_out=bytes_out,
            peak_utilization_pct=round(peak_util, 2),
        )
        data_points.append(dp)

        sum_avg_in += avg_in_mbps
        sum_avg_out += avg_out_mbps
        sum_bytes_in += bytes_in
        sum_bytes_out += bytes_out

    n_points = len(data_points) or 1

    return PortAnalyticsResponse(
        nas_id=nas_id,
        interface_index=interface_index,
        bucket_interval=interval,
        time_window=window,
        data=data_points,
        summary_avg_in_mbps=round(sum_avg_in / n_points, 2),
        summary_avg_out_mbps=round(sum_avg_out / n_points, 2),
        summary_total_bytes_in=sum_bytes_in,
        summary_total_bytes_out=sum_bytes_out,
    )


# [2026-07-07] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Add CSV export endpoint for monthly NAS interface analytics.
# REASON  : Operators need to export monthly usage data for billing and offline analysis.
# IMPACT  : Backend CSV export, NAS interface analytics, frontend download button.
# REF     : NAS-INTERFACE-MONTHLY-EXPORT-2026-07-07
@read_router.get(
    "/{nas_id}/ports/{interface_index}/analytics/export",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def export_monthly_analytics(
    nas_id: int,
    interface_index: int,
    session: SessionDep,
    format: Annotated[
        Literal["csv", "json"], Query(description="Export format")
    ] = "csv",
    window: Annotated[str, Query(description="Historical time window")] = "365 days",
) -> Any:
    """Export monthly NAS interface analytics as CSV or JSON file."""
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    iface_result = await session.execute(
        select(NasInterfaceMonitoring).where(
            and_(
                NasInterfaceMonitoring.nas_id == nas_id,
                NasInterfaceMonitoring.interface_index == interface_index,
            ),
        ),
    )
    iface = iface_result.scalar_one_or_none()
    if not iface:
        raise HTTPException(
            status_code=404, detail="Interface monitoring configuration not found"
        )

    window_delta = {
        "24 hours": timedelta(hours=24),
        "7 days": timedelta(days=7),
        "30 days": timedelta(days=30),
        "365 days": timedelta(days=365),
    }.get(window, timedelta(days=365))

    # [2026-07-07] Fixed: deltas CTE computes per-row, outer SELECT does GROUP BY
    analytics_query = text("""
        WITH ordered AS (
            SELECT
                timestamp,
                if_in_octets,
                if_out_octets,
                bandwidth_utilization_pct,
                LAG(timestamp) OVER (ORDER BY timestamp) AS previous_timestamp,
                LAG(if_in_octets) OVER (ORDER BY timestamp) AS previous_in_octets,
                LAG(if_out_octets) OVER (ORDER BY timestamp) AS previous_out_octets
            FROM nas_interface_telemetry
            WHERE nas_id = :nas_id
              AND interface_index = :iface_idx
              AND timestamp >= NOW() - CAST(:window_delta AS interval)
              AND if_in_octets IS NOT NULL
              AND if_out_octets IS NOT NULL
            ORDER BY timestamp ASC
        ), deltas AS (
            SELECT
                time_bucket(CAST('1 day' AS interval), timestamp) AS interval_bucket,
                CASE
                    WHEN previous_in_octets IS NOT NULL AND if_in_octets >= previous_in_octets
                    THEN if_in_octets - previous_in_octets
                    ELSE 0
                END AS bytes_in,
                CASE
                    WHEN previous_out_octets IS NOT NULL AND if_out_octets >= previous_out_octets
                    THEN if_out_octets - previous_out_octets
                    ELSE 0
                END AS bytes_out,
                CASE WHEN COALESCE(EXTRACT(EPOCH FROM (timestamp - previous_timestamp)), 0) > 0
                    THEN COALESCE(
                        CASE WHEN previous_in_octets IS NOT NULL AND if_in_octets >= previous_in_octets
                            THEN (if_in_octets - previous_in_octets) * 8.0
                            ELSE 0
                        END, 0) / GREATEST(EXTRACT(EPOCH FROM (timestamp - previous_timestamp)), 1)
                    ELSE 0
                END AS avg_in_bps,
                CASE WHEN COALESCE(EXTRACT(EPOCH FROM (timestamp - previous_timestamp)), 0) > 0
                    THEN COALESCE(
                        CASE WHEN previous_out_octets IS NOT NULL AND if_out_octets >= previous_out_octets
                            THEN (if_out_octets - previous_out_octets) * 8.0
                            ELSE 0
                        END, 0) / GREATEST(EXTRACT(EPOCH FROM (timestamp - previous_timestamp)), 1)
                    ELSE 0
                END AS avg_out_bps,
                bandwidth_utilization_pct
            FROM ordered
            WHERE previous_timestamp IS NOT NULL
        )
        SELECT
            interval_bucket,
            COALESCE(SUM(bytes_in), 0) AS bytes_in,
            COALESCE(SUM(bytes_out), 0) AS bytes_out,
            CASE WHEN COALESCE(SUM(CASE WHEN avg_in_bps > 0 THEN 1 ELSE 0 END), 0) > 0
                THEN SUM(CASE WHEN avg_in_bps > 0 THEN avg_in_bps ELSE 0 END) / SUM(CASE WHEN avg_in_bps > 0 THEN 1 ELSE 0 END)
                ELSE 0
            END AS avg_in_bps,
            CASE WHEN COALESCE(SUM(CASE WHEN avg_out_bps > 0 THEN 1 ELSE 0 END), 0) > 0
                THEN SUM(CASE WHEN avg_out_bps > 0 THEN avg_out_bps ELSE 0 END) / SUM(CASE WHEN avg_out_bps > 0 THEN 1 ELSE 0 END)
                ELSE 0
            END AS avg_out_bps,
            MAX(bandwidth_utilization_pct) AS peak_util
        FROM deltas
        GROUP BY interval_bucket
        ORDER BY interval_bucket ASC
    """)

    result = await session.execute(
        analytics_query,
        {
            "window_delta": window_delta,
            "nas_id": nas_id,
            "iface_idx": interface_index,
        },
    )
    rows = result.fetchall()

    iface_name = iface.interface_name or f"if{interface_index}"
    nas_name = nas.shortname or nas.nasname.replace(".", "_")
    timestamp_str = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
    filename = f"nas_{nas_name}_{iface_name}_monthly_{timestamp_str}"

    if format == "json":
        data_points = []
        for row in rows:
            data_points.append(
                {
                    "timestamp": row.interval_bucket.isoformat()
                    if row.interval_bucket
                    else None,
                    "bytes_in": int(row.bytes_in or 0),
                    "bytes_out": int(row.bytes_out or 0),
                    "avg_throughput_in_mbps": round(
                        float(row.avg_in_bps or 0) / 1_000_000, 2
                    ),
                    "avg_throughput_out_mbps": round(
                        float(row.avg_out_bps or 0) / 1_000_000, 2
                    ),
                    "peak_utilization_pct": round(float(row.peak_util or 0), 2),
                }
            )

        import json as json_mod

        content = json_mod.dumps(
            {
                "nas_id": nas_id,
                "nas_name": nas.nasname,
                "interface_index": interface_index,
                "interface_name": iface_name,
                "window": window,
                "exported_at": datetime.now(UTC).isoformat(),
                "data": data_points,
            },
            indent=2,
        )

        return StreamingResponse(
            iter([content]),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{filename}.json"'},
        )

    # CSV format
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "timestamp",
            "bytes_in",
            "bytes_out",
            "avg_throughput_in_mbps",
            "avg_throughput_out_mbps",
            "peak_utilization_pct",
        ]
    )

    for row in rows:
        writer.writerow(
            [
                row.interval_bucket.isoformat() if row.interval_bucket else "",
                int(row.bytes_in or 0),
                int(row.bytes_out or 0),
                round(float(row.avg_in_bps or 0) / 1_000_000, 2),
                round(float(row.avg_out_bps or 0) / 1_000_000, 2),
                round(float(row.peak_util or 0), 2),
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}.csv"'},
    )


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-07-16] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Route monthly interface audit writes through the scheduled bulk aggregation service and expose read-only audit buckets.
# REASON      : Manual-only aggregation left durable monthly usage stale while the UI depended on expiring raw telemetry.
# RISK        : Incorrect counter aggregation could affect usage audit reports.
# MITIGATION  : Idempotent upsert keyed by NAS/interface/month; raw telemetry and existing analytics endpoint remain unchanged.
# TESTING     : Task/service regression tests; targeted endpoint and persistence validation pending.
# APPROVAL    : pending reviewer
# REF         : NAS-INTERFACE-AUDIT-PERSISTENCE-2026-07-16
# ============================================================


@read_router.get(
    "/{nas_id}/ports/{interface_index}/monthly-stats",
    response_model=list[NasInterfaceMonthlyStatsRead],
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
)
async def get_port_monthly_stats(
    nas_id: int,
    interface_index: int,
    session: SessionDep,
    year: Annotated[int | None, Query(ge=2000, le=2100)] = None,
) -> list[NasInterfaceMonthlyStats]:
    """Return durable monthly interface audit buckets for a NAS port."""
    nas_result = await session.execute(select(Nas.id).where(Nas.id == nas_id))
    if nas_result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="NAS not found")

    monitoring_result = await session.execute(
        select(NasInterfaceMonitoring.id).where(
            and_(
                NasInterfaceMonitoring.nas_id == nas_id,
                NasInterfaceMonitoring.interface_index == interface_index,
            ),
        ),
    )
    if monitoring_result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=404, detail="Interface monitoring configuration not found"
        )

    statement = (
        select(NasInterfaceMonthlyStats)
        .where(
            NasInterfaceMonthlyStats.nas_id == nas_id,
            NasInterfaceMonthlyStats.interface_index == interface_index,
        )
        .order_by(
            NasInterfaceMonthlyStats.year.desc(),
            NasInterfaceMonthlyStats.month.desc(),
        )
    )
    if year is not None:
        statement = statement.where(NasInterfaceMonthlyStats.year == year)

    result = await session.execute(statement)
    return list(result.scalars().all())


@router.post(
    "/monthly-stats/refresh",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_WRITE))],
)
async def refresh_monthly_stats(
    session: SessionDep,
) -> dict[str, Any]:
    """Manually refresh durable monthly interface audit buckets."""
    result = await refresh_monthly_interface_stats(session)
    await session.commit()
    return {
        "message": "Monthly interface audit refresh complete.",
        **result,
        "timestamp": datetime.now(UTC).isoformat(),
    }
