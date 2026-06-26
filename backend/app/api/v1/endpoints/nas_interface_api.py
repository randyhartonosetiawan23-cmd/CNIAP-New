"""[2026-05-13] engineer@sistem.id
CHANGE  : Add API endpoints for NAS port-level monitoring
REASON  : Enable per-port/VLAN monitoring with throughput, bandwidth, error tracking
IMPACT  : NAS management UI, Rust SNMP poller, telemetry pipeline
REF     : NAS-PERF-OPTIMIZATION
"""

import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, bindparam, select, text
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
    NasPortStatsResponse,
    PortAnalyticsDataPoint,
    PortAnalyticsResponse,
    PortMetrics,
)
from app.domains.radius.models.radius_models import Nas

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


def _derive_sample_state(
    observed_at: datetime | None,
    freshness_window_hours: int,
) -> tuple[Literal["fresh", "stale", "no_sample"], str | None]:
    if observed_at is None:
        return "no_sample", "no_telemetry_sample"

    freshness_cutoff = datetime.now(UTC) - timedelta(hours=freshness_window_hours)
    normalized_observed_at = observed_at if observed_at.tzinfo else observed_at.replace(tzinfo=UTC)
    if normalized_observed_at < freshness_cutoff:
        return "stale", "stale_telemetry_sample"
    return "fresh", None


def _validate_port_analytics_preset(interval: str, window: str) -> tuple[str, str]:
    normalized_interval = interval.strip().lower()
    normalized_window = window.strip().lower()
    preset = ALLOWED_PORT_ANALYTICS_PRESETS.get((normalized_interval, normalized_window))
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
            sample_state, sample_reason = _derive_sample_state(observed_at, freshness_window_hours)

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
            port_name=str(payload.get("name") or interface.interface_name or f"if-{interface.interface_index}"),
            vlan_id=interface.vlan_id,
            enabled=interface.is_enabled,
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
    except (TypeError, ValueError):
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
    enabled_only: Annotated[bool, Query(description="Filter to enabled interfaces only")] = False,
) -> Any:
    """Get all monitored interfaces for a NAS device."""
    # Verify NAS exists
    nas_result = await session.execute(select(Nas).where(Nas.id == nas_id))
    nas = nas_result.scalar_one_or_none()
    if not nas:
        raise HTTPException(status_code=404, detail="NAS not found")

    # Query interfaces
    query = select(NasInterfaceMonitoring).where(NasInterfaceMonitoring.nas_id == nas_id)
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
    hours: Annotated[int, Query(ge=1, le=168, description="Freshness window in hours for classifying port samples")] = 1,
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

    interfaces_by_index = {interface.interface_index: interface for interface in interfaces}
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
            except (TypeError, ValueError):
                continue
            interface = interfaces_by_index.get(port_index)
            if not interface:
                continue
            metric = _metric_from_redis_payload(interface, parsed, hours)
            if metric:
                redis_metrics[port_index] = metric

    missing_iface_indices = [
        interface.interface_index for interface in interfaces if interface.interface_index not in redis_metrics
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
                    timestamp=datetime.fromisoformat(v["timestamp"]) if v.get("timestamp") else None,
                    **{kk: vv for kk, vv in v.items() if kk != "timestamp"},
                )
                for k, v in cached_payload.items()
            }
        else:
            batch_query = text("""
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
            WHERE nas_id = :nas_id AND interface_index IN :indices
            ORDER BY interface_index, timestamp DESC
        """).bindparams(bindparam("indices", expanding=True))

            telemetry_result = await session.execute(
                batch_query,
                {"nas_id": nas_id, "indices": tuple(missing_iface_indices)},
            )
            telemetry_rows = telemetry_result.fetchall()
            tel_map = {row.interface_index: row for row in telemetry_rows}
            # [2026-06-07] OPT-6: cache the result for 5s
            if cache.redis and telemetry_rows:
                cache_payload = {
                    row.interface_index: {
                        **{k: v for k, v in row._asdict().items() if k != "timestamp"},
                        "timestamp": row.timestamp.isoformat() if row.timestamp else None,
                    }
                    for row in telemetry_rows
                }
                await cache.set(fallback_cache_key, cache_payload, ttl=5)

    for interface in interfaces:
        redis_metric = redis_metrics.get(interface.interface_index)
        if redis_metric:
            port_metrics.append(redis_metric)
            total_throughput += (redis_metric.throughput_in_mbps or 0.0) + (redis_metric.throughput_out_mbps or 0.0)
            total_errors += (redis_metric.errors_in or 0) + (redis_metric.errors_out or 0)
            total_discards += (redis_metric.discards_in or 0) + (redis_metric.discards_out or 0)
            continue

        row = tel_map.get(interface.interface_index)
        if row:
            sample_state, sample_reason = _derive_sample_state(row.timestamp, hours)
            throughput_in_mbps = (row.throughput_in_bps / 1_000_000) if row.throughput_in_bps is not None else None
            throughput_out_mbps = (row.throughput_out_bps / 1_000_000) if row.throughput_out_bps is not None else None

            metric = PortMetrics(
                port_index=interface.interface_index,
                port_name=interface.interface_name or f"if-{interface.interface_index}",
                vlan_id=interface.vlan_id,
                enabled=interface.is_enabled,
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
            )

            port_metrics.append(metric)
            total_throughput += (throughput_in_mbps or 0.0) + (throughput_out_mbps or 0.0)
            total_errors += (row.errors_in or 0) + (row.errors_out or 0)
            total_discards += (row.discards_in or 0) + (row.discards_out or 0)
        else:
            metric = PortMetrics(
                port_index=interface.interface_index,
                port_name=interface.interface_name or f"if-{interface.interface_index}",
                vlan_id=interface.vlan_id,
                enabled=interface.is_enabled,
                sample_state="no_sample",
                sample_reason="no_telemetry_sample",
            )
            port_metrics.append(metric)

    return NasPortStatsResponse(
        nas_id=nas_id,
        nas_name=nas.nasname,
        ports=port_metrics,
        total_throughput_mbps=round(total_throughput, 2),
        total_errors=total_errors,
        total_discards=total_discards,
        timestamp=datetime.now(UTC),
    )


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
    existing_indices = {item.interface_index for item in existing_result.scalars().all()}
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
    interval: Annotated[str, Query(description="TimescaleDB time bucket interval (e.g. '1h', '1d')")] = "1h",
    window: Annotated[str, Query(description="Historical time window SQL interval string (e.g. '24 hours', '30 days')")] = "30 days",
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
        raise HTTPException(status_code=404, detail="Interface monitoring configuration not found")

    interval, window = _validate_port_analytics_preset(interval, window)

    # [2026-06-01] Codex
    # CHANGE  : Route long-range daily NAS interface analytics through the daily continuous aggregate.
    # REASON  : The raw interface hypertable only keeps 30 days of detail, so 365-day ledger reads must use the materialized day bucket.
    # IMPACT  : NAS port analytics latency, Timescale read pressure, and long-range history accuracy.
    # REF     : docs/architecture/inter_service_contracts.md
    if interval == "1d":
        analytics_query = text("""
            SELECT
                day_bucket AS interval_bucket,
                avg_in_bps,
                avg_out_bps,
                86400 AS bucket_seconds,
                peak_utilization_pct AS peak_util
            FROM nas_interface_daily_stats
            WHERE nas_id = :nas_id
              AND interface_index = :iface_idx
              AND day_bucket >= NOW() - (:window::interval)
            ORDER BY day_bucket ASC
        """)
    else:
        # Use TimescaleDB native time_bucket function to aggregate historical data
        analytics_query = text("""
            SELECT
                time_bucket(:interval::interval, timestamp) AS interval_bucket,
                AVG(throughput_in_bps) AS avg_in_bps,
                AVG(throughput_out_bps) AS avg_out_bps,
                EXTRACT(EPOCH FROM (:interval::interval)) AS bucket_seconds,
                MAX(bandwidth_utilization_pct) AS peak_util
            FROM nas_interface_telemetry
            WHERE nas_id = :nas_id
              AND interface_index = :iface_idx
              AND timestamp >= NOW() - (:window::interval)
            GROUP BY interval_bucket
            ORDER BY interval_bucket ASC
        """)

    result = await session.execute(
        analytics_query,
        {
            "interval": interval,
            "window": window,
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
        # Convert bps to mbps
        avg_in_mbps = (row.avg_in_bps or 0.0) / 1_000_000
        avg_out_mbps = (row.avg_out_bps or 0.0) / 1_000_000

        # Calculate approximate bytes transferred during this interval window
        # avg speed (bytes/sec) * duration (sec)
        bytes_in = int((row.avg_in_bps or 0.0) / 8 * row.bucket_seconds)
        bytes_out = int((row.avg_out_bps or 0.0) / 8 * row.bucket_seconds)

        dp = PortAnalyticsDataPoint(
            timestamp=row.interval_bucket,
            avg_throughput_in_mbps=round(avg_in_mbps, 2),
            avg_throughput_out_mbps=round(avg_out_mbps, 2),
            total_bytes_in=bytes_in,
            total_bytes_out=bytes_out,
            peak_utilization_pct=round(row.peak_util or 0.0, 2),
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
