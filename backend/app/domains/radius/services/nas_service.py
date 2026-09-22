import asyncio
import json
import secrets
import string
from datetime import UTC, datetime, timedelta
from ipaddress import AddressValueError, ip_address
from typing import TYPE_CHECKING, Any

from sqlalchemy import bindparam, func, or_, text
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlalchemy.orm import noload
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.observability.services.zabbix_rpc_service import zabbix_rpc_service
from app.domains.radius.models.radius_models import Nas
from app.domains.radius.schemas.nas import (
    NasCreate,
    NasFlowPeer,
    NasFlowSummary,
    NasUpdate,
)
from app.domains.radius.services.nas_freshness_policy import get_freshness_policy
from app.domains.radius.services.nas_telemetry_keys import canonical_nas_channel_key
from app.domains.topology.models.topology import Rack, Site
from app.security.encryption import field_encryption
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.nas")

_RESOURCE_TELEMETRY_FIELDS = frozenset(
    {
        "memory_percent",
        "memory_metric_source",
        "memory_metric_reason",
        "storage_percent",
        "storage_size_bytes",
        "storage_metric_source",
        "storage_metric_reason",
        "storage_semantics",
        "snmp_profile_version",
    },
)


# [DATE: 2026-08-31] OpenCode
# CHANGE  : Define the bounded lookback shared by NAS flow freshness probes.
# REASON  : The NAS inventory and detail summary must agree that a sample older
#           than the bounded operational window is absent, not merely stale.
# IMPACT  : NAS flow channel state and flow summary response semantics.
# REF     : NAS-FLOW-FRESHNESS-CONSISTENCY-2026-08-31
_FLOW_SAMPLE_LOOKBACK = timedelta(hours=24)
_FLOW_PEER_STATEMENT_TIMEOUT = "750ms"


class NasService(CRUDBase[Nas, NasCreate, NasUpdate]):
    """Service layer for NAS (Network Access Server).

    Purpose:
    - Additional guards & helpers on top of generic CRUD.
    - Lightweight validation for nasname (consistent IP/hostname).
    - Helper for finding NAS by nasname / site / rack.
    - Special logging when secret is rotated (without leaking values).
    - Zabbix integration for monitored NAS.

    Secure SDLC Notes:
    - Shared secret is NEVER logged.
    - Secret complexity validation is done in Pydantic schema (NasCreate/NasUpdate),
      this service only adds business logic protection.
    """

    # ------------------------------------------------------------------
    # Lookup helpers
    # ------------------------------------------------------------------

    async def get(
        self,
        session: AsyncSession,
        id: Any,
    ) -> Nas | None:
        """Retrieve a single record by primary key with telemetry join."""
        # [2026-05-17] engineer@sistem.id
        # CHANGE  : Replaced DeviceStatus.updated_at with DeviceStatus.last_seen
        # REASON  : updated_at returns stale creation time; last_seen holds the actual telemetry sync time
        # IMPACT  : nas_service, backend-frontend telemetry sync visibility
        # REF     : none
        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen select statements in get_by_id.
        # REASON  : Supporting Solusi B (Model Status Ganda) to retrieve new status fields from the database.
        # IMPACT  : get_by_id NAS service, API details endpoint
        # REF     : none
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
            .where(Nas.id == id)
        )
        result = await session.execute(stmt)
        row = result.mappings().first()

        if not row:
            return None

        # [2026-05-26] Codex
        # CHANGE  : Load Rust SNMP state through the same batch helper used by list reads.
        # REASON  : Single-detail and list responses must share one Redis telemetry contract.
        # IMPACT  : NAS detail freshness, SNMP reason metadata, and rollback consistency.
        # REF     : NAS-RUST-SNMP-STABILITY
        state_by_id = await self._load_snmp_states([int(row["Nas"].id)])
        nas = await self._overlay_telemetry(
            row["Nas"],
            row,
            session=session,
            raw_tel=state_by_id.get(int(row["Nas"].id)),
            include_persistent_interfaces=True,
        )
        await self._apply_telemetry_channels(session, [nas])
        return nas

    async def get_multi_with_total(
        self,
        session: AsyncSession,
        *,
        skip: int = 0,
        limit: int = 100,
        filter_soft_deleted: bool = True,
    ) -> tuple[list[Nas], int]:
        """Retrieve multiple records with total count and telemetry overlay."""
        # 1. Query Total
        stmt_count = select(func.count(Nas.id)).where(Nas.is_deleted.is_(False))
        result_count = await session.execute(stmt_count)
        total = result_count.scalar_one()

        # [2026-05-17] engineer@sistem.id
        # CHANGE  : Replaced DeviceStatus.updated_at with DeviceStatus.last_seen
        # REASON  : updated_at returns stale creation time; last_seen holds the actual telemetry sync time
        # IMPACT  : nas_service, backend-frontend telemetry sync visibility
        # REF     : none
        # 2. Query Items with Join
        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen select statements in get_multi_with_total.
        # REASON  : Supporting Solusi B (Model Status Ganda) to retrieve new status fields from the database.
        # IMPACT  : get_multi_with_total NAS service, API list endpoint
        # REF     : none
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
            # [2026-06-07] Codex
            # CHANGE  : Disable ORM relationship loading for NAS registry list.
            # REASON  : Registry sync should not load per-interface Timescale telemetry rows; live metrics are overlaid from Rust/Redis and bounded channel probes.
            # IMPACT  : NAS list latency and database pressure; detail/port telemetry endpoints remain responsible for relationship-level data.
            # REF     : NAS-REGISTRY-SYNC-RECOVERY
            .options(
                noload(Nas.site),
                noload(Nas.rack),
                noload(Nas.room),
                noload(Nas.endpoints),
                noload(Nas.interface_monitors),
                noload(Nas.interface_telemetry),
            )
            .where(Nas.is_deleted.is_(False))
            .offset(skip)
            .limit(limit)
        )
        result = await session.execute(stmt)
        rows = result.mappings().all()

        # [FIX 2026-05-11] Avoid gathering session-using tasks in parallel.
        # Redis calls are fine, but anything that might touch the DB must be guarded
        # or simplified. Since we removed session usage from _overlay_telemetry,
        # gather() is now safe for Redis/Zabbix RPC calls.
        # [2026-05-26] Codex
        # CHANGE  : Batch-load Rust SNMP Redis states before per-row overlay.
        # REASON  : NAS inventory must avoid one Redis connection/GET per row while keeping Rust telemetry as source of truth.
        # IMPACT  : NAS list latency, Redis connection pressure, and frontend table freshness.
        # REF     : NAS-RUST-SNMP-STABILITY
        state_by_id = await self._load_snmp_states([int(row["Nas"].id) for row in rows])
        tasks = [
            self._overlay_telemetry(
                row["Nas"],
                row,
                session=session,
                raw_tel=state_by_id.get(int(row["Nas"].id)),
            )
            for row in rows
        ]
        items = list(await asyncio.gather(*tasks))
        await self._apply_telemetry_channels(session, items)

        # [DIAGNOSTIC] Check first item type
        if items:
            logger.info(
                "nas.get_multi.type_check",
                type=str(type(items[0])),
                first_id=getattr(items[0], "id", None),
            )

        return items, total

    async def get_multi(
        self,
        session: AsyncSession,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Nas]:
        """Retrieve multiple records with telemetry overlay."""
        items, _ = await self.get_multi_with_total(session, skip=skip, limit=limit)
        return items

    @staticmethod
    def _snmp_telemetry_db_index() -> int:
        """Canonical Redis DB index for Rust-owned SNMP telemetry."""
        return settings.REDIS_DB

    @staticmethod
    def _snmp_telemetry_source() -> str:
        return "rust_snmp"

    @staticmethod
    def _preferred_latency_key() -> str:
        """Canonical latency key for NAS overlays."""
        return "icmp_latency_ms"

    @staticmethod
    def _snmp_stale_after() -> timedelta:
        """Canonical SNMP freshness window used by NAS table/detail overlays."""
        # [2026-08-25] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Derive the SNMP window from the centralized freshness policy
        #           instead of a local hardcoded 300s.
        # REASON  : Two independent 300s constants drifted conceptually from the
        #           Rust poll cadence and left zero scheduling grace, causing
        #           healthy devices to flap snmp=stale between cycles. One policy
        #           constant (300s interval + 150s grace) now owns this decision.
        # IMPACT  : telemetry_channels.snmp state on NAS list/detail overlays.
        # REF     : NAS-SNMP-FRESHNESS-GRACE-2026-08-25
        return get_freshness_policy().get_threshold("snmp").stale_after

    @staticmethod
    def _parse_telemetry_datetime(value: datetime | str | None) -> datetime | None:
        """Normalize Redis/DB telemetry timestamps to UTC-aware datetimes."""
        if value is None:
            return None
        if isinstance(value, datetime):
            return value if value.tzinfo else value.replace(tzinfo=UTC)
        if isinstance(value, str) and value:
            try:
                parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                return None
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)
        return None

    @staticmethod
    def _canonical_channel_key(nas_id: int, channel: str) -> str:
        """Return the Rust-owned NAS telemetry channel key.

        Rust writes literal NAS IDs without Redis Cluster hash-tag braces. The
        backend must use the same key for live ICMP/SNMP/flow/radius overlays;
        otherwise it silently falls back to stale DeviceStatus values.
        """
        return canonical_nas_channel_key(nas_id, channel)

    async def _load_snmp_states(self, nas_ids: list[int]) -> dict[int, dict[str, Any]]:
        """Batch-load canonical DB0 NAS channels for the overlay.

        [2026-06-01] Codex
        CHANGE  : Merge DB0 namespaced SNMP, ICMP, flow, radius, and interface channels in one loader.
        REASON  : The backend overlay now reads only Rust-owned channel state.
        IMPACT  : NAS list/detail overlays, summary reads, and Redis DB0 canonical reads.
        REF     : docs/architecture/inter_service_contracts.md
        """
        unique_ids = [nas_id for nas_id in dict.fromkeys(nas_ids) if nas_id is not None]
        if not unique_ids or not cache.redis:
            return {}

        states: dict[int, dict[str, Any]] = {}
        clients: list[Any] = []

        def merge_json_values(
            ids: list[int],
            values: list[str | None],
            *,
            channel: str,
        ) -> None:
            for nas_id, value in zip(ids, values, strict=False):
                if not value:
                    continue
                try:
                    parsed = json.loads(value)
                except json.JSONDecodeError:
                    logger.warning(
                        "nas.channel_state.invalid_json",
                        nas_id=nas_id,
                        channel=channel,
                    )
                    continue
                if not isinstance(parsed, dict):
                    continue
                target = states.setdefault(nas_id, {})
                if channel == "icmp":
                    target["is_online"] = bool(parsed.get("is_online", False))
                    target["icmp_latency_ms"] = parsed.get("latency_ms")
                    target["icmp_last_seen"] = parsed.get("last_seen")
                    target["icmp_error_reason"] = parsed.get("reason")
                else:
                    if channel == "snmp":
                        target.update(parsed)

        # [2026-06-01] Codex
        # CHANGE  : Merge canonical per-interface hashes into the NAS overlay.
        # REASON  : Interface freshness must come from the Rust-owned interface hash instead of the slower SNMP summary payload.
        # IMPACT  : NAS detail/list overlay and interface freshness display.
        # REF     : docs/architecture/inter_service_contracts.md
        def merge_interface_hashes(
            ids: list[int],
            values: list[dict[str, Any] | None],
            *,
            channel: str,
        ) -> None:
            for nas_id, hash_values in zip(ids, values, strict=False):
                if not hash_values:
                    continue

                interfaces: list[dict[str, Any]] = []
                for _, raw_value in hash_values.items():
                    if not raw_value:
                        continue
                    try:
                        parsed = json.loads(raw_value)
                    except json.JSONDecodeError:
                        logger.warning(
                            "nas.channel_state.invalid_json",
                            nas_id=nas_id,
                            channel=channel,
                        )
                        continue
                    if isinstance(parsed, dict):
                        interfaces.append(parsed)

                if not interfaces:
                    continue

                interfaces.sort(key=lambda item: int(item.get("index", 0) or 0))
                states.setdefault(nas_id, {})["interfaces"] = interfaces

        try:
            canonical_redis = await cache._get_target_redis(settings.REDIS_DB)
            if canonical_redis:
                clients.append(canonical_redis)
                snmp_keys = [
                    self._canonical_channel_key(nas_id, "snmp") for nas_id in unique_ids
                ]
                icmp_keys = [
                    self._canonical_channel_key(nas_id, "icmp") for nas_id in unique_ids
                ]
                merge_json_values(
                    unique_ids,
                    await canonical_redis.mget(snmp_keys),
                    channel="snmp",
                )
                merge_json_values(
                    unique_ids,
                    await canonical_redis.mget(icmp_keys),
                    channel="icmp",
                )

                pipeline = canonical_redis.pipeline(transaction=False)
                for nas_id in unique_ids:
                    pipeline.hgetall(self._canonical_channel_key(nas_id, "flow"))
                    pipeline.hgetall(self._canonical_channel_key(nas_id, "radius"))
                    pipeline.hgetall(self._canonical_channel_key(nas_id, "interfaces"))
                channel_hashes = await pipeline.execute()
                for index, nas_id in enumerate(unique_ids):
                    base = index * 3
                    flow_state = channel_hashes[base] or {}
                    radius_state = channel_hashes[base + 1] or {}
                    interface_state = channel_hashes[base + 2] or {}
                    target = states.setdefault(nas_id, {})
                    # [2026-07-07] CNIAP-NAS-FLOW-STABILITY-2026-07-07
                    # CHANGE  : Gate Redis flow hash bps by flow_last_seen freshness.
                    # REASON  : Stale Redis flow data (e.g. 20+ hours old) was surfaced
                    #           as live traffic. The Redis hash has no TTL, so we must
                    #           check freshness in application before overriding backend state.
                    # IMPACT  : NAS inventory traffic display, KPI totals, flow channel.
                    # REF     : CNIAP-NAS-FLOW-STABILITY-2026-07-07
                    flow_last_seen_raw = flow_state.get("last_seen")
                    flow_fresh = False
                    if flow_last_seen_raw:
                        try:
                            _seen = __import__("datetime").datetime.fromisoformat(
                                flow_last_seen_raw.replace("Z", "+00:00"),
                            )
                            if _seen.tzinfo is None:
                                _seen = _seen.replace(
                                    tzinfo=__import__("datetime").timezone.utc,
                                )
                            flow_fresh = (
                                __import__("datetime").datetime.now(
                                    __import__("datetime").timezone.utc,
                                )
                                - _seen
                            ).total_seconds() < settings.NAS_FLOW_STALE_AFTER_SECONDS
                        except ValueError, TypeError:
                            flow_fresh = False
                    if flow_fresh:
                        for field in ("traffic_in_bps", "traffic_out_bps"):
                            if field in flow_state:
                                target[field] = flow_state[field]
                    if flow_last_seen_raw:
                        target["flow_last_seen"] = flow_last_seen_raw
                    if radius_state.get("active_sessions") is not None:
                        target["active_sessions"] = radius_state["active_sessions"]
                    if radius_state.get("last_seen"):
                        target["radius_last_seen"] = radius_state["last_seen"]
                    if radius_state.get("session_count_observed_at"):
                        target["session_count_observed_at"] = radius_state[
                            "session_count_observed_at"
                        ]
                    if interface_state:
                        merge_interface_hashes(
                            [nas_id],
                            [interface_state],
                            channel="interfaces",
                        )
        except Exception as e:
            logger.warning("nas.canonical_state.batch_load_failed", error=str(e))

        for client in clients:
            if client is not cache.redis:
                await client.close()

        logger.debug(
            "nas.channel_state.batch_loaded",
            requested=len(unique_ids),
            loaded=len(states),
            canonical_channels=len(states),
        )
        return states

    async def _load_persistent_interface_overlay(
        self,
        session: AsyncSession,
        nas_id: int,
    ) -> list[dict[str, Any]]:
        """Build NAS interface overlay from persistent DB state when Redis is unavailable."""
        # [2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Load persisted interface monitoring rows with latest TimescaleDB telemetry as a Redis fallback.
        # REASON  : NAS detail must show saved/discovered interfaces without requiring operators to click Discover via Rust after Redis expiry.
        # IMPACT  : NAS service detail read path and frontend interface table initial state.
        # REF     : NAS-DETAIL-PERSISTENT-INTERFACE-FALLBACK-2026-07-07
        result = await session.execute(
            text("""
            WITH latest AS (
                SELECT DISTINCT ON (nas_id, interface_index)
                    nas_id,
                    interface_index,
                    "timestamp",
                    throughput_in_bps,
                    throughput_out_bps,
                    packets_in_per_sec,
                    packets_out_per_sec,
                    errors_in,
                    errors_out,
                    discards_in,
                    discards_out,
                    bandwidth_utilization_pct
                FROM nas_interface_telemetry
                WHERE nas_id = :nas_id
                ORDER BY nas_id, interface_index, "timestamp" DESC
            )
            SELECT
                m.interface_index,
                m.interface_name,
                m.interface_alias,
                m.if_speed_bps,
                m.is_enabled,
                latest."timestamp" AS observed_at,
                latest.throughput_in_bps,
                latest.throughput_out_bps,
                latest.packets_in_per_sec,
                latest.packets_out_per_sec,
                latest.errors_in,
                latest.errors_out,
                latest.discards_in,
                latest.discards_out,
                latest.bandwidth_utilization_pct
            FROM nas_interface_monitoring AS m
            LEFT JOIN latest
                ON latest.nas_id = m.nas_id
               AND latest.interface_index = m.interface_index
            WHERE m.nas_id = :nas_id
              AND m.is_enabled IS TRUE
            ORDER BY m.interface_index ASC, m.interface_name ASC
            """),
            {"nas_id": nas_id},
        )
        rows = result.mappings().all()
        now = datetime.now(UTC)
        interfaces: list[dict[str, Any]] = []
        for row in rows:
            observed_at = row.get("observed_at")
            if observed_at is not None and observed_at.tzinfo is None:
                observed_at = observed_at.replace(tzinfo=UTC)
            if observed_at is None:
                sample_state = "no_sample"
                sample_reason = "persisted_monitor_without_telemetry_sample"
            elif now - observed_at <= timedelta(minutes=15):
                sample_state = "fresh"
                sample_reason = None
            else:
                sample_state = "stale"
                sample_reason = "latest_persisted_telemetry_is_stale"

            interfaces.append(
                {
                    "name": row.get("interface_name")
                    or f"ifIndex-{row['interface_index']}",
                    "index": int(row["interface_index"]),
                    "status": "unknown",
                    "admin_status": None,
                    "speed_bps": int(row.get("if_speed_bps") or 0),
                    "traffic_in_bps": int(row.get("throughput_in_bps") or 0),
                    "traffic_out_bps": int(row.get("throughput_out_bps") or 0),
                    "packets_in": int(row.get("packets_in_per_sec") or 0),
                    "packets_out": int(row.get("packets_out_per_sec") or 0),
                    "observed_at": observed_at.isoformat()
                    if observed_at is not None
                    else None,
                    "sample_state": sample_state,
                    "sample_reason": sample_reason,
                    "errors_in": int(row.get("errors_in") or 0),
                    "errors_out": int(row.get("errors_out") or 0),
                    "discards_in": int(row.get("discards_in") or 0),
                    "discards_out": int(row.get("discards_out") or 0),
                    "bandwidth_utilization_pct": float(
                        row.get("bandwidth_utilization_pct") or 0.0,
                    ),
                    "description": row.get("interface_alias"),
                },
            )
        return interfaces

    async def get_nas_telemetry_summary(self, session: AsyncSession) -> dict[str, Any]:
        """Aggregate telemetry data for all monitored devices from Redis/DB.

        [2026-05-18] engineer@sistem.id
        CHANGE  : Implemented centralized high-performance live telemetry summary.
        REASON  : Eliminate client-side reduce bottleneck and default API limit inaccuracies.
        IMPACT  : nas_service, new telemetry summary endpoint
        REF     : none
        """
        # 1. Fetch all non-deleted, monitored devices from DB
        stmt = select(Nas.id, Nas.is_monitored).where(Nas.is_deleted.is_(False))
        result = await session.execute(stmt)
        nas_rows = result.all()

        total = len(nas_rows)
        monitored_ids = [row[0] for row in nas_rows if row[1]]
        monitored_count = len(monitored_ids)

        # [2026-06-01] Codex
        # CHANGE  : Split monitored NAS summary into reachable, unreachable, unknown, and degraded buckets.
        # REASON  : Summary cards must distinguish transport failure from stale or missing telemetry instead of overloading one degraded number.
        # IMPACT  : NAS telemetry summary contract, dashboard accuracy, and operator triage semantics.
        # REF     : docs/architecture/inter_service_contracts.md
        online = 0
        offline = 0
        reachable = 0
        unreachable = 0
        unknown = 0
        degraded = 0
        sessions = 0
        traffic_in = 0
        traffic_out = 0
        total_latency = 0.0
        latency_count = 0

        if monitored_ids and cache.redis:
            # [2026-05-31] Codex
            # CHANGE  : Reuse the pipelined channel loader for summary calculations.
            # REASON  : Summary and detail views must share ICMP/SNMP semantics without N Redis round-trips.
            # IMPACT  : NAS telemetry summary accuracy and Redis pressure.
            # REF     : NAS-REDIS-CHANNEL-OWNERSHIP
            latency_key = self._preferred_latency_key()
            fallback_latency_key = (
                "latency_ms" if latency_key == "icmp_latency_ms" else "icmp_latency_ms"
            )
            now = datetime.now(UTC)
            icmp_stale_after = timedelta(seconds=settings.NAS_ICMP_STALE_AFTER_SECONDS)
            flow_stale_after = timedelta(seconds=settings.NAS_FLOW_STALE_AFTER_SECONDS)
            radius_stale_after = timedelta(
                seconds=settings.NAS_RADIUS_STALE_AFTER_SECONDS,
            )
            states = await self._load_snmp_states(monitored_ids)
            for nas_id in monitored_ids:
                tel = states.get(nas_id)
                if not tel:
                    unknown += 1
                    offline += 1
                    continue
                try:
                    icmp_last_seen = tel.get("icmp_last_seen")
                    icmp_seen_at = None
                    if isinstance(icmp_last_seen, str) and icmp_last_seen:
                        icmp_seen_at = datetime.fromisoformat(
                            icmp_last_seen.replace("Z", "+00:00"),
                        )
                        if icmp_seen_at.tzinfo is None:
                            icmp_seen_at = icmp_seen_at.replace(tzinfo=UTC)
                    icmp_fresh = bool(
                        icmp_seen_at and now - icmp_seen_at <= icmp_stale_after,
                    )
                    is_online = bool(tel.get("is_online", False))
                    if not icmp_fresh:
                        unknown += 1
                        offline += 1
                    elif is_online:
                        online += 1
                        reachable += 1
                    else:
                        unreachable += 1
                        offline += 1

                    latency_raw = tel.get(latency_key)
                    if latency_raw is None:
                        latency_raw = tel.get(fallback_latency_key)
                    latency = float(latency_raw or 0.0)
                    if icmp_fresh and is_online and latency > 0:
                        total_latency += latency
                        latency_count += 1
                        if latency > 100:
                            degraded += 1

                    radius_last_seen = tel.get("radius_last_seen")
                    radius_seen_at = None
                    if isinstance(radius_last_seen, str) and radius_last_seen:
                        radius_seen_at = datetime.fromisoformat(
                            radius_last_seen.replace("Z", "+00:00"),
                        )
                        if radius_seen_at.tzinfo is None:
                            radius_seen_at = radius_seen_at.replace(tzinfo=UTC)
                    radius_observed_at_raw = tel.get("session_count_observed_at")
                    radius_observed_at = None
                    if (
                        isinstance(radius_observed_at_raw, str)
                        and radius_observed_at_raw
                    ):
                        radius_observed_at = datetime.fromisoformat(
                            radius_observed_at_raw.replace("Z", "+00:00"),
                        )
                        if radius_observed_at.tzinfo is None:
                            radius_observed_at = radius_observed_at.replace(tzinfo=UTC)
                    radius_fresh = bool(
                        (radius_seen_at and now - radius_seen_at <= radius_stale_after)
                        or (
                            radius_observed_at
                            and now - radius_observed_at <= radius_stale_after
                        ),
                    )
                    if radius_fresh:
                        sessions += int(
                            tel.get("active_sessions")
                            or tel.get("active_clients")
                            or 0,
                        )

                    flow_last_seen = tel.get("flow_last_seen")
                    flow_seen_at = None
                    if isinstance(flow_last_seen, str) and flow_last_seen:
                        flow_seen_at = datetime.fromisoformat(
                            flow_last_seen.replace("Z", "+00:00"),
                        )
                        if flow_seen_at.tzinfo is None:
                            flow_seen_at = flow_seen_at.replace(tzinfo=UTC)
                    if flow_seen_at and now - flow_seen_at <= flow_stale_after:
                        traffic_in += int(tel.get("traffic_in_bps") or 0)
                        traffic_out += int(tel.get("traffic_out_bps") or 0)
                except TypeError, ValueError:
                    unknown += 1
                    offline += 1

        # 3. Calculate reachability for the current sample window.
        current_reachability = (
            (reachable / monitored_count * 100) if monitored_count > 0 else 100.0
        )
        avg_latency = (total_latency / latency_count) if latency_count > 0 else 0.0

        # Preserve legacy offline semantics while exposing explicit unknown state.
        if offline == 0 and online == 0 and monitored_count > 0:
            offline = monitored_count
            unknown = monitored_count

        return {
            "total": total,
            "monitored": monitored_count,
            "online": online,
            "offline": offline,
            "reachable": reachable,
            "unreachable": unreachable,
            "unknown": unknown,
            "degraded": degraded,
            "sessions": sessions,
            "traffic_in_bps": traffic_in,
            "traffic_out_bps": traffic_out,
            "average_latency_ms": round(avg_latency, 2),
            "current_reachability_pct": round(current_reachability, 2),
            "availability_pct": round(current_reachability, 2),
            "failed_auth": 0,
        }

    async def get_flow_summary(
        self,
        session: AsyncSession,
        nas_id: int,
        hours: int = 24,
    ) -> NasFlowSummary | None:
        """Return aggregate Rust flow telemetry for one NAS."""
        nas_result = await session.execute(
            select(Nas.id, Nas.nasname).where(Nas.id == nas_id),
        )
        nas_row = nas_result.first()
        if not nas_row:
            return None

        now = datetime.now(UTC)
        cutoff = now - timedelta(hours=hours)
        freshness_cutoff = max(cutoff, now - _FLOW_SAMPLE_LOOKBACK)
        summary = NasFlowSummary(
            nas_id=nas_id,
            exporter=str(nas_row.nasname),
            window_hours=hours,
            state="inactive",
            reason="no_flow_sample",
        )
        projection_query = text("""
            SELECT
                MAX(hour_bucket) AS latest_bucket,
                COALESCE(SUM(total_bytes), 0)::bigint AS bytes,
                COALESCE(SUM(total_packets), 0)::bigint AS packets,
                COALESCE(SUM(total_flows), 0)::bigint AS flows
            FROM flow_stats_nas_hourly
            WHERE device_id = :nas_id
              AND hour_bucket >= :cutoff
              AND hour_bucket < :now
        """)
        raw_totals_query = text("""
            SELECT
                COALESCE(SUM(bytes), 0)::bigint AS bytes,
                COALESCE(SUM(packets), 0)::bigint AS packets,
                COALESCE(SUM(flow_count), 0)::bigint AS flows
            FROM flow_stats_1min
            WHERE device_id = :nas_id AND time >= :cutoff
        """)
        latest_query = text("""
            SELECT time AS latest_seen
            FROM flow_stats_1min
            WHERE device_id = :nas_id AND time >= :cutoff
            ORDER BY time DESC
            LIMIT 1
        """)
        # ============================================================
        # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-08-31] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Read NAS top-peer breakdowns from the 5-minute flow hypertable,
        #               isolate each optional query, and cap peer enrichment at 750ms.
        # REASON      : The 1-minute hypertable is retained for only seven days and
        #               makes a 168-hour grouped peer scan unnecessarily expensive;
        #               an optional peer failure must not poison the summary session.
        # RISK        : Five-minute samples are less granular than the live one-minute
        #               table, and a timed-out peer query may omit peer details.
        # MITIGATION  : Preserve the same device/time predicate, use the indexed
        #               5-minute aggregate retained for 30 days, cap results at five,
        #               use a 750ms per-peer timeout, and keep totals/freshness
        #               independent from peer enrichment.
        # TESTING     : Focused NAS flow-summary regression, Ruff, and query-plan review.
        # APPROVAL    : Pending repository review.
        # REF         : NAS-FLOW-TREND-SOURCE-2026-08-31
        # ============================================================
        peer_query = """
            SELECT {peer_column}::text AS ip,
                   COALESCE(SUM(bytes), 0)::bigint AS bytes,
                   COALESCE(SUM(packets), 0)::bigint AS packets,
                   COALESCE(SUM(flow_count), 0)::bigint AS flows
            FROM flow_stats_5min
            WHERE device_id = :nas_id AND time >= :cutoff
            GROUP BY {peer_column}
            ORDER BY bytes DESC
            LIMIT 5
        """

        projection_totals = None
        try:
            # Optional projection reads are isolated so a missing relation or
            # timeout cannot poison the caller's transaction before fallback.
            async with session.begin_nested():
                await session.execute(text("SET LOCAL statement_timeout = '3000ms'"))
                projection_totals = (
                    (
                        await session.execute(
                            projection_query,
                            {"nas_id": nas_id, "cutoff": cutoff, "now": now},
                        )
                    )
                    .mappings()
                    .first()
                )
        except SAError as e:
            logger.warning(
                "nas.flow_summary.projection_unavailable",
                nas_id=nas_id,
                error=str(e),
            )

        if projection_totals and projection_totals["latest_bucket"] is not None:
            summary.bytes = int(projection_totals["bytes"] or 0)
            summary.packets = int(projection_totals["packets"] or 0)
            summary.flows = int(projection_totals["flows"] or 0)
        else:
            try:
                async with session.begin_nested():
                    await session.execute(
                        text("SET LOCAL statement_timeout = '3000ms'"),
                    )
                    raw_totals = (
                        (
                            await session.execute(
                                raw_totals_query,
                                {"nas_id": nas_id, "cutoff": cutoff},
                            )
                        )
                        .mappings()
                        .first()
                    )
                if raw_totals:
                    summary.bytes = int(raw_totals["bytes"] or 0)
                    summary.packets = int(raw_totals["packets"] or 0)
                    summary.flows = int(raw_totals["flows"] or 0)
            except SAError as e:
                logger.warning(
                    "nas.flow_summary.raw_fallback_failed",
                    nas_id=nas_id,
                    error=str(e),
                )
                summary.state = "unknown"
                summary.reason = "flow_summary_unavailable"
                return summary

        try:
            async with session.begin_nested():
                await session.execute(text("SET LOCAL statement_timeout = '3000ms'"))
                latest = (
                    (
                        await session.execute(
                            latest_query,
                            {"nas_id": nas_id, "cutoff": freshness_cutoff},
                        )
                    )
                    .mappings()
                    .first()
                )
        except SAError as e:
            logger.warning(
                "nas.flow_summary.freshness_query_failed",
                nas_id=nas_id,
                error=str(e),
            )
            summary.state = "unknown"
            summary.reason = "flow_freshness_unavailable"
            latest = None

        if latest and latest["latest_seen"]:
            summary.latest_seen = latest["latest_seen"]
            channel = self._sample_channel(
                summary.latest_seen,
                source="rust_flow_aggregate",
                stale_after=timedelta(
                    seconds=settings.NAS_FLOW_STALE_AFTER_SECONDS,
                ),
                missing_reason="no_flow_sample",
            )
            summary.state = channel["state"]
            summary.reason = channel["reason"]

        for column, target in (
            ("src_ip", "top_sources"),
            ("dst_ip", "top_destinations"),
        ):
            try:
                async with session.begin_nested():
                    await session.execute(
                        text(
                            f"SET LOCAL statement_timeout = '{_FLOW_PEER_STATEMENT_TIMEOUT}'",
                        ),
                    )
                    rows = (
                        (
                            await session.execute(
                                text(peer_query.format(peer_column=column)),
                                {"nas_id": nas_id, "cutoff": cutoff},
                            )
                        )
                        .mappings()
                        .all()
                    )
                setattr(
                    summary,
                    target,
                    [
                        NasFlowPeer(
                            ip=str(row["ip"]),
                            bytes=int(row["bytes"] or 0),
                            packets=int(row["packets"] or 0),
                            flows=int(row["flows"] or 0),
                        )
                        for row in rows
                    ],
                )
            except SAError as e:
                logger.warning(
                    "nas.flow_summary.peer_enrichment_failed",
                    nas_id=nas_id,
                    peer_column=column,
                    error=str(e),
                )
                setattr(summary, target, [])

        return summary

    async def _apply_telemetry_channels(
        self,
        session: AsyncSession,
        nas_items: list[Nas],
    ) -> None:
        """Attach batch-loaded protocol states to NAS objects for API serialization."""
        if not nas_items:
            return

        nas_ids = tuple(int(nas.id) for nas in nas_items if nas.id is not None)
        nas_names = tuple(nas.nasname for nas in nas_items)
        flow_seen: dict[int, datetime] = {}
        dns_seen: dict[str, datetime] = {}
        # [2026-07-07] CNIAP-NAS-FLOW-STABILITY-2026-07-07
        # CHANGE  : Reduce flow channel probe window from 30min to 5min.
        # REASON  : Channel freshness is about current liveness, not historical
        #           data. A 5-minute window is sufficient and avoids scanning
        #           older chunks in the hypertable.
        # IMPACT  : NAS list/detail flow channel probe query performance.
        # REF     : CNIAP-NAS-FLOW-STABILITY-2026-07-07
        flow_probe_cutoff = datetime.now(UTC) - timedelta(minutes=5)
        dns_probe_cutoff = datetime.now(UTC) - timedelta(hours=2)

        if not nas_ids:
            return

        # [2026-06-07] Codex
        # CHANGE  : Move optional flow/DNS telemetry lookups to isolated short-timeout sessions.
        # REASON  : NAS registry sync must not wait on slow Timescale telemetry aggregates or leave the request session in PendingRollbackError.
        # IMPACT  : NAS list/detail returns registry data promptly; flow/dns channels degrade to no sample when optional telemetry queries time out.
        # REF     : NAS-REGISTRY-SYNC-RECOVERY
        # [2026-06-08] Codex
        # CHANGE  : Bound flow channel probing to recent latest-sample lookups instead of a 7-day MAX aggregate.
        # REASON  : Channel freshness only needs minutes-scale evidence; scanning compressed 7-day flow chunks caused registry sync timeouts despite the device/time index.
        # IMPACT  : NAS registry flow channel becomes fast and intentionally reports no sample when only old flow data exists.
        # REF     : NAS-REGISTRY-SYNC-RECOVERY
        try:
            async with AsyncSessionLocal() as telemetry_session:
                await telemetry_session.execute(
                    text("SET LOCAL statement_timeout = '1500ms'"),
                )
                flow_rows = (
                    (
                        await telemetry_session.execute(
                            text("""
                            SELECT DISTINCT ON (device_id) device_id, time AS last_seen
                            FROM flow_stats_1min
                            WHERE device_id IN :nas_ids
                              AND time >= :cutoff
                            ORDER BY device_id, time DESC
                        """).bindparams(bindparam("nas_ids", expanding=True)),
                            {"nas_ids": nas_ids, "cutoff": flow_probe_cutoff},
                        )
                    )
                    .mappings()
                    .all()
                )
                flow_seen = {
                    int(row["device_id"]): row["last_seen"] for row in flow_rows
                }
                await telemetry_session.commit()
        except Exception as e:
            logger.warning(
                "nas.telemetry_channels.flow_query_failed",
                error=str(e),
                error_type=type(e).__name__,
            )

        try:
            async with AsyncSessionLocal() as telemetry_session:
                await telemetry_session.execute(
                    text("SET LOCAL statement_timeout = '1500ms'"),
                )
                dns_rows = (
                    (
                        await telemetry_session.execute(
                            text("""
                            SELECT DISTINCT ON (nas_ip) nas_ip, timestamp AS last_seen
                            FROM traffic_dns_logs
                            WHERE nas_ip IN :nas_names
                              AND timestamp >= :cutoff
                            ORDER BY nas_ip, timestamp DESC
                        """).bindparams(bindparam("nas_names", expanding=True)),
                            {"nas_names": nas_names, "cutoff": dns_probe_cutoff},
                        )
                    )
                    .mappings()
                    .all()
                )
                dns_seen = {str(row["nas_ip"]): row["last_seen"] for row in dns_rows}
                await telemetry_session.commit()
        except Exception as e:
            logger.warning(
                "nas.telemetry_channels.dns_query_failed",
                error=str(e),
                error_type=type(e).__name__,
            )

        for nas in nas_items:
            disabled = not bool(nas.is_enabled)
            snmp_last_seen = getattr(nas, "last_seen", None)
            icmp_last_seen = getattr(nas, "icmp_last_seen", None)
            radius_last_seen = getattr(nas, "last_radius_seen", None)
            snmp_error_reason = getattr(nas, "snmp_error_reason", None)
            snmp_channel = self._activity_channel(
                bool(getattr(nas, "is_snmp_active", False)),
                snmp_last_seen,
                source=self._snmp_telemetry_source(),
                # [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Use SNMP-specific freshness instead of the RADIUS stale window.
                # REASON  : SNMP poll accuracy must not depend on AAA traffic thresholds.
                # IMPACT  : NAS table/detail SNMP state, KPI reachability confidence.
                # REF     : NAS-TELEMETRY-VALIDITY-2026-07-06
                stale_after=self._snmp_stale_after(),
                missing_reason="no_snmp_sample",
                inactive_reason="snmp_poll_inactive",
                disabled=disabled,
            )
            # [2026-05-26] Codex
            # CHANGE  : Prefer Rust poller failure reason when SNMP is not healthy.
            # REASON  : The UI needs timeout/no-schema/auth diagnostics, not only generic inactive state.
            # IMPACT  : telemetry_channels.snmp.reason and NAS table/detail troubleshooting.
            # REF     : NAS-RUST-SNMP-STABILITY
            if snmp_error_reason and snmp_channel["state"] != "healthy":
                snmp_channel["reason"] = snmp_error_reason
            radius_channel = self._sample_channel(
                radius_last_seen,
                source="freeradius",
                stale_after=timedelta(seconds=settings.NAS_RADIUS_STALE_AFTER_SECONDS),
                missing_reason="no_radius_sample",
                disabled=disabled,
            )
            if radius_channel["state"] == "healthy":
                nas.__dict__["is_radius_active"] = True

            channels = {
                "snmp": snmp_channel,
                "icmp": self._activity_channel(
                    bool(getattr(nas, "is_online", False)),
                    icmp_last_seen,
                    source="rust_icmp",
                    stale_after=timedelta(
                        seconds=settings.NAS_ICMP_STALE_AFTER_SECONDS,
                    ),
                    missing_reason="no_icmp_sample",
                    inactive_reason="icmp_unreachable",
                    disabled=disabled,
                ),
                "flow": self._sample_channel(
                    flow_seen.get(int(nas.id)) if nas.id is not None else None,
                    source="rust_flow_aggregate",
                    stale_after=timedelta(
                        seconds=settings.NAS_FLOW_STALE_AFTER_SECONDS,
                    ),
                    missing_reason="no_flow_sample",
                    disabled=disabled,
                ),
                "dns": self._sample_channel(
                    dns_seen.get(nas.nasname),
                    source="rust_dns_syslog",
                    stale_after=timedelta(minutes=15),
                    missing_reason="no_dns_sample",
                    disabled=disabled,
                ),
                "radius": radius_channel,
            }
            nas.__dict__["telemetry_channels"] = channels

            # [PHASE-1C] Derive overall freshness state from telemetry channels
            _fp = get_freshness_policy()
            channel_states = [
                ch.get("state", "unknown")
                for ch in channels.values()
                if ch.get("state") not in (None, "unknown")
            ]
            _mapped = []
            for cs in channel_states:
                if cs == "healthy":
                    _mapped.append("fresh")
                elif cs in ("degraded", "stale"):
                    _mapped.append("stale")
                else:
                    _mapped.append("no_sample")
            nas.__dict__["overall_freshness_state"] = (
                _fp.derive_overall_state(_mapped) if _mapped else "unknown"
            )
            nas.__dict__["freshness_policy_version"] = "v1"

    @staticmethod
    def _sample_channel(
        last_seen: datetime | str | None,
        *,
        source: str,
        stale_after: timedelta,
        missing_reason: str,
        disabled: bool = False,
    ) -> dict[str, Any]:
        if disabled:
            return {
                "state": "inactive",
                "last_seen": None,
                "reason": "nas_disabled",
                "source": source,
            }
        if not last_seen:
            return {
                "state": "inactive",
                "last_seen": None,
                "reason": missing_reason,
                "source": source,
            }
        if isinstance(last_seen, str):
            try:
                normalized = last_seen.replace("Z", "+00:00")
                last_seen = datetime.fromisoformat(normalized)
            except ValueError:
                return {
                    "state": "inactive",
                    "last_seen": None,
                    "reason": "invalid_timestamp",
                    "source": source,
                }
        seen = last_seen if last_seen.tzinfo else last_seen.replace(tzinfo=UTC)
        stale = datetime.now(UTC) - seen > stale_after
        return {
            "state": "stale" if stale else "healthy",
            "last_seen": seen,
            "reason": "stale_sample" if stale else None,
            "source": source,
        }

    @classmethod
    def _activity_channel(
        cls,
        active: bool,
        last_seen: datetime | None,
        *,
        source: str,
        stale_after: timedelta,
        missing_reason: str,
        inactive_reason: str,
        disabled: bool = False,
    ) -> dict[str, Any]:
        sampled = cls._sample_channel(
            last_seen,
            source=source,
            stale_after=stale_after,
            missing_reason=missing_reason,
            disabled=disabled,
        )
        if disabled or active:
            return sampled
        if sampled["state"] == "healthy":
            sampled["state"] = "degraded"
        sampled["reason"] = inactive_reason
        return sampled

    async def _overlay_telemetry(
        self,
        nas_obj: Nas,
        row: Any,
        session: AsyncSession | None = None,
        force_assets: bool = False,
        raw_tel: dict[str, Any] | None = None,
        include_persistent_interfaces: bool = False,
    ) -> Nas:
        """Helper to overlay Redis and DB telemetry onto a Nas object.

        [2026-05-09] Antigravity
        CHANGE  : Added session support and asset persistence logic.
        REASON  : User requested permanent storage of discovered MAC/Firmware.
        """
        # [2026-05-21] Codex
        # CHANGE  : Prefer Rust-owned telemetry state for NAS overlays.
        # REASON  : SNMP runtime status is now owned by the Rust data plane; NAS reads
        #           must not trigger Go/Zabbix polling fallbacks during Rust cutover.
        # IMPACT  : NAS list/detail telemetry source and SNMP frontend state.
        # REF     : NAS-RUST-TELEMETRY-CUTOVER
        if raw_tel is None:
            raw_tel = (await self._load_snmp_states([int(nas_obj.id)])).get(
                int(nas_obj.id),
            )
        if not isinstance(raw_tel, dict):
            raw_tel = {}

        # 1. Start with Database Fallbacks (from DeviceStatus join)
        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen mapping in _overlay_telemetry.
        # REASON  : Supporting Solusi B (Model Status Ganda) to map new status fields to the returned Nas object.
        # IMPACT  : _overlay_telemetry NAS service, API responses
        # REF     : none
        tel_data = {
            "is_online": row["is_online"] if row["is_online"] is not None else False,
            "is_snmp_active": row["is_snmp_active"]
            if row["is_snmp_active"] is not None
            else False,
            "is_radius_active": row["is_radius_active"]
            if row["is_radius_active"] is not None
            else False,
            "last_radius_seen": row["last_radius_seen"],
            # [2026-05-26] Codex
            # CHANGE  : Carry Rust SNMP diagnostic metadata through the NAS overlay.
            # REASON  : Frontend detail/table need poll latency and failure reason without reading Redis directly.
            # IMPACT  : NasRead serialization, telemetry channel reason, NAS detail diagnostics.
            # REF     : NAS-RUST-SNMP-STABILITY
            "snmp_poll_latency_ms": None,
            "snmp_error_reason": None,
            "cpu_percent": row["cpu_percent"],
            # [2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Seed CPU temperature from device_status before applying live Redis overlays.
            # REASON  : Rust SNMP can temporarily omit temperature; API must keep the last verified Zabbix/DB value instead of returning null.
            # IMPACT  : NAS detail/list API, frontend CPU temperature display, SNMP Redis fallback behavior.
            # REF     : NAS-SNMP-CPU-TEMP-STABILITY-2026-07-07
            "cpu_temperature": row["cpu_temperature"],
            "memory_percent": row["memory_percent"],
            "storage_percent": None,
            "storage_size_bytes": None,
            "memory_metric_source": None,
            "memory_metric_reason": None,
            "storage_metric_source": None,
            "storage_metric_reason": None,
            "storage_semantics": None,
            "snmp_profile_version": None,
            "uptime_seconds": row["uptime_seconds"],
            "active_sessions": row["active_sessions"] or 0,
            "traffic_in_bps": row["traffic_in_bps"] or 0,
            "traffic_out_bps": row["traffic_out_bps"] or 0,
            "latency_ms": row["latency_ms"],
            "packet_loss": row["packet_loss"],
            "availability_pct": row["availability_pct"],
            "last_seen": row["last_seen"],
            "mac_address": row["mac_address"]
            or getattr(nas_obj, "management_mac", None),
            "site_name": row.get("site_name"),
            "rack_name": row.get("rack_name"),
            "vendor": getattr(nas_obj, "vendor", None),
            "model": getattr(nas_obj, "model", None),
            "serial_number": getattr(nas_obj, "serial_number", None),
        }

        # 2. Overlay with Redis/Zabbix High-Frequency Data
        if raw_tel:
            # [2026-05-25] Codex
            # CHANGE  : Prefer the configured latency key with rollback-safe fallback.
            # REASON  : Prevent SNMP poll duration from overwriting the UI latency contract while keeping legacy data readable.
            # IMPACT  : NAS detail/list API overlays and frontend table latency cells.
            # REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
            # [2026-05-26] Codex
            # CHANGE  : Keep `last_seen` authoritative from the DB row instead of Redis overlay.
            # REASON  : DB/device_status owns SNMP freshness; Redis state is used for fast metric merges only.
            # IMPACT  : NAS API overlay consistency and telemetry timestamp stability.
            # REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
            latency_key = self._preferred_latency_key()
            fallback_latency_key = (
                "latency_ms" if latency_key == "icmp_latency_ms" else "icmp_latency_ms"
            )
            mapping = {
                "is_online": ("is_online", bool),
                "is_snmp_active": ("is_snmp_active", bool),
                "icmp_last_seen": ("icmp_last_seen", str),
                "last_radius_seen": ("radius_last_seen", str),
                "snmp_poll_latency_ms": ("snmp_poll_latency_ms", float),
                "snmp_error_reason": ("reason", str),
                "last_seen": ("last_seen", str),
                "cpu_percent": ("cpu_percent", float),
                "cpu_temperature": ("cpu_temperature", float),
                "memory_percent": ("memory_percent", float),
                "storage_percent": ("storage_percent", float),
                "storage_size_bytes": ("storage_size_bytes", int),
                # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Carry dynamic memory/storage provenance through detail reads.
                # REASON  : List and detail contracts must expose the same verified
                #           metric source/reason/profile metadata.
                # IMPACT  : NAS detail API additive telemetry fields.
                # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
                "memory_metric_source": ("memory_metric_source", str),
                "memory_metric_reason": ("memory_metric_reason", str),
                "storage_metric_source": ("storage_metric_source", str),
                "storage_metric_reason": ("storage_metric_reason", str),
                "storage_semantics": ("storage_semantics", str),
                "snmp_profile_version": ("snmp_profile_version", str),
                "uptime_seconds": ("uptime_seconds", int),
                "active_sessions": ("active_sessions", int),
                "active_clients": (
                    "active_sessions",
                    int,
                ),  # Support both naming conventions
                "traffic_in_bps": ("traffic_in_bps", int),
                "traffic_out_bps": ("traffic_out_bps", int),
                "mac_address": ("mac_address", str),
                "serial_number": ("serial_number", str),
                "vendor": ("vendor", str),
                "model": ("model", str),
                "firmware_version": ("firmware_version", str),
                "interfaces": ("interfaces", list),
            }
            for target_key, (source_key, type_cast) in mapping.items():
                if source_key in raw_tel:
                    try:
                        val = raw_tel[source_key]
                        if val is None and target_key in _RESOURCE_TELEMETRY_FIELDS:
                            tel_data[target_key] = None
                        elif val is not None:
                            # [2026-05-19] engineer@sistem.id
                            # CHANGE  : Convert empty string 'last_seen' from Redis to None.
                            # REASON  : Prevents Pydantic validation error in NasRead schema when a newly created NAS has not been polled yet.
                            # IMPACT  : nas_service, backend-frontend API communication
                            # REF     : none
                            if target_key == "last_seen" and val == "":
                                tel_data[target_key] = None
                            elif target_key == "last_seen" and isinstance(val, str):
                                tel_data[target_key] = datetime.fromisoformat(
                                    val.replace("Z", "+00:00"),
                                )
                            # [2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
                            # CHANGE  : Reject impossible Redis CPU values and normalize MikroTik deci-Celsius temperature samples.
                            # REASON  : Rust SNMP live Redis values can temporarily expose raw/wrong OID data (for example CPU > 100%), which must not override verified DB/Zabbix fallbacks in operator UI.
                            # IMPACT  : NAS API overlay contract, Redis SNMP integration, frontend NAS detail/list telemetry stability.
                            # REF     : NAS-SNMP-CPU-TEMP-STABILITY-2026-07-07
                            elif target_key == "cpu_percent":
                                cpu_value = float(val)
                                if 0.0 <= cpu_value <= 100.0:
                                    tel_data[target_key] = cpu_value
                            elif target_key == "cpu_temperature":
                                temperature_value = float(val)
                                if 200.0 < temperature_value < 2000.0:
                                    temperature_value /= 10.0
                                if -20.0 <= temperature_value <= 150.0:
                                    tel_data[target_key] = temperature_value
                            elif target_key == "storage_percent":
                                storage_value = float(val)
                                if 0.0 <= storage_value <= 100.0:
                                    tel_data[target_key] = storage_value
                                else:
                                    tel_data["storage_metric_reason"] = (
                                        "invalid_storage_percent"
                                    )
                            elif target_key == "storage_size_bytes":
                                storage_size = int(val)
                                if storage_size >= 0:
                                    tel_data[target_key] = storage_size
                                else:
                                    tel_data["storage_metric_reason"] = (
                                        "invalid_storage_size_bytes"
                                    )
                            else:
                                tel_data[target_key] = type_cast(val)
                    except ValueError, TypeError:
                        pass

            latency_raw = raw_tel.get(latency_key)
            if latency_raw is None:
                latency_raw = raw_tel.get(fallback_latency_key)
            if latency_raw is not None:
                try:
                    tel_data["latency_ms"] = float(latency_raw)
                except ValueError, TypeError:
                    pass

        # [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Derive is_radius_active from fresh RADIUS samples when device_status lags.
        # REASON  : Fresh accounting/auth activity was rendered as RADIUS degraded because DB flags were stale.
        # IMPACT  : NAS list/detail status, session confidence, RADIUS telemetry badge accuracy.
        # REF     : NAS-TELEMETRY-VALIDITY-2026-07-06
        radius_seen_at = self._parse_telemetry_datetime(
            tel_data.get("last_radius_seen"),
        )
        if radius_seen_at is not None:
            radius_fresh = datetime.now(UTC) - radius_seen_at <= timedelta(
                seconds=settings.NAS_RADIUS_STALE_AFTER_SECONDS,
            )
            if radius_fresh:
                tel_data["is_radius_active"] = True

        # Rust is the live SNMP source. Persistent asset refresh and optional
        # Zabbix exports stay on explicit sync paths instead of NAS read paths.

        # [2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Add persistent DB fallback for NAS detail interface overlays when Redis live hashes are empty.
        # REASON  : Interface rows were Redis-only, so the detail UI appeared empty until Rust Discover refreshed Redis even though monitoring and telemetry were already stored.
        # IMPACT  : /radius/nas/{id} detail payload, NAS detail frontend initial rendering, Redis-expiry behavior.
        # REF     : NAS-DETAIL-PERSISTENT-INTERFACE-FALLBACK-2026-07-07
        if (
            include_persistent_interfaces
            and session is not None
            and not tel_data.get("interfaces")
        ):
            try:
                # [2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Isolate the optional persistent-interface query in a savepoint.
                # REASON  : PostgreSQL marks the whole request transaction failed after a
                #           query error unless the error is rolled back to a savepoint.
                # IMPACT  : NAS detail fallback failures no longer poison later DB work.
                # REF     : NAS-PERSISTENT-FALLBACK-SAVEPOINT-2026-07-20
                async with session.begin_nested():
                    persistent_interfaces = (
                        await self._load_persistent_interface_overlay(
                            session,
                            int(nas_obj.id),
                        )
                    )
                if persistent_interfaces:
                    tel_data["interfaces"] = persistent_interfaces
            except (
                Exception
            ) as exc:  # defensive: telemetry overlay must not break NAS detail reads
                logger.warning(
                    "nas.interfaces.persistent_fallback_failed",
                    nas_id=int(nas_obj.id),
                    error=str(exc),
                )

        # [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE  : Only force offline if both RADIUS (is_enabled) and Telemetry (is_monitored) are disabled.
        # REASON  : Access Points and switches are monitored via ICMP/SNMP without acting as RADIUS AAA clients.
        # IMPACT  : AP and Switch telemetry, ICMP ping reachability, and online status overlay.
        # REF     : NAS-AP-ICMP-TELEMETRY-2026-08-20
        if not nas_obj.is_enabled and not nas_obj.is_monitored:
            tel_data["is_online"] = False
            tel_data["is_snmp_active"] = False
            tel_data["is_radius_active"] = False
            tel_data["last_radius_seen"] = None
            tel_data["latency_ms"] = None
            tel_data["cpu_percent"] = None
            tel_data["memory_percent"] = None
            tel_data["storage_percent"] = None
            tel_data["storage_size_bytes"] = None
            tel_data["memory_metric_source"] = None
            tel_data["memory_metric_reason"] = None
            tel_data["storage_metric_source"] = None
            tel_data["storage_metric_reason"] = None
            tel_data["storage_semantics"] = None
            tel_data["snmp_profile_version"] = None
            tel_data["traffic_in_bps"] = None
            tel_data["traffic_out_bps"] = None
            tel_data["active_sessions"] = None
            tel_data.pop("interfaces", None)
        elif not nas_obj.is_enabled:
            tel_data["is_radius_active"] = False
            tel_data["last_radius_seen"] = None
            tel_data["active_sessions"] = None

        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Enforce None for empty string last_seen after all merges.
        # REASON  : Prevents fallback paths from overwriting normalized None values with empty string.
        # IMPACT  : _overlay_telemetry serialization safety
        # REF     : none
        if tel_data.get("last_seen") == "":
            tel_data["last_seen"] = None

        # 3. Final Mapping to Nas Object (Safe Injection for Pydantic Serialization)
        # We use __dict__ update to bypass SQLModel's strict column validation
        # [2026-05-13] Antigravity
        # CHANGE  : Removed 'if v is not None' filter during dict update.
        # REASON  : Ensures explicit 'None' assignments (e.g. cleared latency when disabled) override any lingering or default values on the SQLModel instance.
        nas_obj.__dict__.update(tel_data)

        # Explicitly update persistent SQLModel descriptors to guarantee schema serialization
        if tel_data.get("serial_number"):
            nas_obj.serial_number = tel_data["serial_number"]
        if tel_data.get("mac_address"):
            nas_obj.management_mac = tel_data["mac_address"]
        if tel_data.get("vendor"):
            nas_obj.vendor = tel_data["vendor"]
        if tel_data.get("model"):
            nas_obj.model = tel_data["model"]
        if tel_data.get("firmware_version"):
            nas_obj.firmware_version = tel_data["firmware_version"]

        # Explicitly preserve site/rack names for UI
        if row.get("site_name"):
            nas_obj.__dict__["site_name"] = row["site_name"]
        if row.get("rack_name"):
            nas_obj.__dict__["rack_name"] = row["rack_name"]

        return nas_obj

    # [2026-05-31] Codex
    # CHANGE  : Added a lookup-only DB0 reconcile path for existing NAS records.
    # REASON  : DEV startup needs Rust attribution keys without rewriting metadata, telemetry, or external systems.
    # IMPACT  : Development startup performs one lightweight DB read and Redis lookup refresh.
    # REF     : NAS-REDIS-CHANNEL-OWNERSHIP
    async def sync_canonical_lookup_to_redis(
        self,
        session: AsyncSession,
    ) -> dict[str, int]:
        """[RUST DB0 LOOKUP SYNC] Reconcile canonical NAS reverse lookups only.

        This intentionally avoids metadata, telemetry state, and external RPCs
        so DEV startup remains lightweight and cannot erase live samples.
        """
        stmt = select(Nas).where(Nas.is_deleted.is_(False))
        result = await session.execute(stmt)
        nas_items = result.scalars().all()

        count = 0
        for nas in nas_items:
            await cache.set(
                f"cniap:nas:lookup:ip:{nas.nasname}",
                nas.id,
                ttl=None,
                db_index=settings.REDIS_DB,
            )
            # [2026-06-05] Codex
            # CHANGE  : Maintain a compact DB0 NAS lookup IP index for Rust.
            # REASON  : Rust cache refresh must not SCAN the full Redis DB0 keyspace on every interval.
            # IMPACT  : Adds cniap:nas:lookup:ips set membership alongside existing lookup keys.
            # REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
            await cache.sadd(
                "cniap:nas:lookup:ips",
                nas.nasname,
                db_index=settings.REDIS_DB,
            )
            count += 1

        logger.info("nas.service.sync_canonical_lookup_to_redis.complete", count=count)
        return {"synced": count}

    async def reconcile_nas_session_counts(
        self,
        session: AsyncSession,
    ) -> dict[str, int]:
        """[SESSION RECONCILE] Sync Redis radius channel from radacct.

        # [2026-06-29] Codex
        # CHANGE  : Extended reconcile to write ALL NAS and use session_count_observed_at.
        # REASON  : Previous version only wrote NAS with active sessions and set last_seen,
        #           which prevented stale detection. Now writes every NAS (including 0 sessions)
        #           with a separate session_count_observed_at field so the summary can
        #           distinguish fresh reconcile from actual radius activity.
        # IMPACT  : NAS Active Sessions accuracy, radius channel stale detection.
        # REF     : NAS-SESSION-COUNT-GAP
        #
        # COUNT METHOD — validated against live data:
        #   We count radacct rows WHERE acctstoptime IS NULL grouped by NAS IP.
        #   Cross-referencing DB acctsessionid with Redis radius:user_sessions:*
        #   set members confirms 0 zombie sessions on this deployment (all 143
        #   DB-open sessions are confirmed in Redis). host() is used to strip the
        #   /32 CIDR suffix from the PostgreSQL INET column so the IP matches
        #   Nas.nasname. Verified via EXPLAIN that host() still triggers
        #   Index Only Scan on ix_radacct_nas_active (TimescaleDB chunk planner
        #   applies the WHERE predicate before the expression function).
        """
        if not cache.redis:
            logger.warning("nas.reconcile_sessions.no_redis")
            return {"reconciled": 0}

        # 1. Get session counts from radacct
        stmt = text("""
            SELECT host(nasipaddress) AS nas_ip, COUNT(*) AS session_count
            FROM radacct
            WHERE acctstoptime IS NULL
            GROUP BY host(nasipaddress)
        """)
        result = await session.execute(stmt)
        rows = result.mappings().all()
        session_by_ip = {str(row["nas_ip"]): row["session_count"] for row in rows}

        # 2. Get all non-deleted NAS
        nas_stmt = select(Nas.id, Nas.nasname).where(Nas.is_deleted.is_(False))
        nas_result = await session.execute(nas_stmt)
        all_nas = nas_result.all()

        now_iso = datetime.now(UTC).isoformat()
        reconciled = 0
        for nas_row in all_nas:
            nas_id = int(nas_row.id)
            nas_ip = nas_row.nasname
            session_count = session_by_ip.get(nas_ip, 0)
            redis_key = self._canonical_channel_key(nas_id, "radius")
            try:
                # Write session count and observation timestamp.
                # Do NOT update last_seen — that field tracks actual radius activity
                # from radius_accounting_consumer and must not be inflated by reconcile.
                await cache.hset(
                    redis_key,
                    mapping={
                        "active_sessions": str(session_count),
                        "session_count_observed_at": now_iso,
                    },
                    db_index=settings.REDIS_DB,
                )
                reconciled += 1
            except Exception as e:
                logger.warning(
                    "nas.reconcile_sessions.write_failed",
                    nas_id=nas_id,
                    error=str(e),
                )

        logger.info(
            "nas.reconcile_sessions.complete",
            nas_total=len(all_nas),
            nas_with_sessions_from_db=len(rows),
            reconciled=reconciled,
        )
        return {"reconciled": reconciled}

    async def sync_all_to_redis(self, session: AsyncSession) -> dict[str, int]:
        """[POLLER SYNC] Reconcile all NAS devices to Redis.

        Useful for:
        - Recovery after Redis flush.
        - Ensuring Go Engine sees all devices after architecture changes.
        """
        stmt = select(Nas).where(Nas.is_deleted.is_(False))
        result = await session.execute(stmt)
        nas_items = result.scalars().all()

        count = 0
        for nas in nas_items:
            # 1. Metadata
            await cache.hset(
                f"nas:meta:{nas.id}",
                mapping={
                    "ip": nas.nasname,
                    "community": nas.community or "public",
                },
                db_index=settings.REDIS_DB_GO,
            )
            # 1.5 Reverse lookup for IP -> ID
            await cache.set(
                f"nas:lookup:ip:{nas.nasname}",
                nas.id,
                ttl=None,
                db_index=settings.REDIS_DB_GO,
            )
            await cache.set(
                f"cniap:nas:lookup:ip:{nas.nasname}",
                nas.id,
                ttl=None,
                db_index=settings.REDIS_DB,
            )
            await cache.sadd(
                "cniap:nas:lookup:ips",
                nas.nasname,
                db_index=settings.REDIS_DB,
            )
            # [2026-06-01] Codex
            # CHANGE  : Keep Redis reconciliation limited to metadata and lookup keys.
            # REASON  : Rust now owns the live telemetry channels; this sync must not seed deprecated state.
            # IMPACT  : NAS recovery sync no longer writes telemetry:nas:*:state.
            # REF     : docs/architecture/inter_service_contracts.md
            count += 1

        logger.info("nas.service.sync_all_to_redis.complete", count=count)
        return {"synced": count}

    async def get_by_nasname(
        self,
        session: AsyncSession,
        nasname: str,
    ) -> Nas | None:
        """Get single NAS by nasname field.

        Useful for:
        - Duplicate validation at service level
        - Fast lookup from router IP/hostname
        """
        stmt = select(Nas).where(Nas.nasname == nasname)
        result = await session.execute(stmt)
        return result.scalars().first()

    async def get_by_ip(
        self,
        session: AsyncSession,
        ip: str,
    ) -> Nas | None:
        """Alias for get_by_nasname since we use IP as nasname key."""
        return await self.get_by_nasname(session, nasname=ip)

    async def get_by_any_ip(
        self,
        session: AsyncSession,
        ip_or_hostname: str,
    ) -> Nas | None:
        """Get NAS by either primary nasname or one of its aliases.
        [PERFORMANCE] Uses Postgres ARRAY contains operator (@>) via GIN index.
        """
        # [QUERY] Find NAS by primary IP or alias
        # Check primary nasname first
        stmt = select(Nas).where(
            or_(
                Nas.nasname == ip_or_hostname,
                text(":ip = ANY(aliases)").bindparams(ip=ip_or_hostname),
            ),
        )
        result = await session.execute(stmt)
        return result.scalars().first()

    async def list_by_site(
        self,
        session: AsyncSession,
        site_id: int,
    ) -> list[Nas]:
        """Get all NAS in a site/building.
        Sorted by nasname for consistent display.
        """
        stmt = select(Nas).where(Nas.site_id == site_id).order_by(Nas.nasname)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def list_by_rack(
        self,
        session: AsyncSession,
        rack_id: int,
    ) -> list[Nas]:
        """Get all NAS in a specific rack."""
        stmt = select(Nas).where(Nas.rack_id == rack_id).order_by(Nas.nasname)
        result = await session.execute(stmt)
        return list(result.scalars().all())

    # ------------------------------------------------------------------
    # ENRICHED READ (JOIN DeviceStatus)
    # ------------------------------------------------------------------

    # ------------------------------------------------------------------
    # Override CREATE dengan guard tambahan
    # ------------------------------------------------------------------

    async def create(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        obj_in: NasCreate,
        created_by: str | None = None,
    ) -> Nas:
        """Create new NAS with extra guards:

        - Normalize/lightweight validation of IP/hostname.
        - Hard-fail if nasname is already taken (logically unique).
        - Log event without leaking secret.
        - Trigger Zabbix Registration if monitored.
        """
        # Normalize nasname at service level (strip)
        nasname = obj_in.nasname.strip()

        # Try validating as IP (optional, does not enforce IP)
        try:
            ip_address(nasname)
            # If valid IP, at least we know no weird characters
        except AddressValueError:
            # Not IP -> treat as hostname, no problem
            logger.debug("nas.create.nasname_not_ip", nasname=nasname)

        # Inject back to schema so stored value is normalized
        obj_in = obj_in.model_copy(update={"nasname": nasname})

        # [SECURITY] Auto-generate secret if user does not provide one (None or empty string)
        secret_value = (
            obj_in.secret.get_secret_value()
            if hasattr(obj_in.secret, "get_secret_value")
            else str(obj_in.secret)
            if obj_in.secret is not None
            else ""
        )
        if not secret_value:
            # Generate 32 chars alphanumeric (High Entropy)
            alphabet = string.ascii_letters + string.digits
            secret_val = "".join(secrets.choice(alphabet) for _ in range(32))
            from pydantic import SecretStr

            # Update obj_in with generated secret
            obj_in = obj_in.model_copy(update={"secret": SecretStr(secret_val)})

        # Check duplication
        try:
            existing = await self.get_by_nasname(session, nasname)
        except SAError as e:
            logger.exception(
                "nas.create.dependency_query_error",
                nasname=nasname,
                error=str(e),
            )
            msg = "Failed to read NAS data from database."
            raise RuntimeError(msg) from e

        if existing is not None:
            logger.warning(
                "nas.create.duplicate_nasname",
                nasname=nasname,
                existing_id=existing.id,
            )
            msg = f"NAS with nasname '{nasname}' is already registered."
            raise ValueError(msg)

        # Never log secret!
        logger.info(
            "nas.create.request",
            nasname=nasname,
            type=getattr(obj_in.type_, "value", obj_in.type_),
            site_id=obj_in.site_id,
            rack_id=obj_in.rack_id,
            created_by=created_by,
        )

        # [FIX] SecretStr handling: Ensure we pass raw string to DB, not '**********'
        # jsonable_encoder used in CRUDBase.create will mask SecretStr.
        # We invoke model_dump and extract the value manually.
        create_data = obj_in.model_dump()
        if obj_in.secret is not None:
            create_data["secret"] = (
                obj_in.secret.get_secret_value()
                if hasattr(obj_in.secret, "get_secret_value")
                else str(obj_in.secret)
            )

        try:
            # Pass dict to super().create (runtime compatible with CRUDBase)
            nas = await super().create(
                session,
                obj_in=create_data,
                created_by=created_by,
            )
        except SAError as e:
            logger.exception("nas.create.failed", nasname=nasname, error=str(e))
            msg = "Failed to save NAS to database."
            raise RuntimeError(msg) from e

        logger.info(
            "nas.create.success",
            id=nas.id,
            nasname=nas.nasname,
            type=getattr(nas.type_, "value", nas.type_),
        )

        # [2026-05-16] Antigravity
        # CHANGE  : Delegated metadata and Zabbix synchronization to unified helper.
        # REASON  : Ensures SNMPv3 USM credentials are consistently synced to all engines.
        await self._sync_to_external_engines(nas)

        # [2026-06-01] Codex
        # CHANGE  : Remove legacy telemetry state seeding from NAS creation.
        # REASON  : Rust owns the canonical SNMP, ICMP, flow, radius, and interface channels.
        # IMPACT  : NAS create flow no longer writes deprecated telemetry:nas:*:state keys.
        # REF     : docs/architecture/inter_service_contracts.md

        # [PERF] Invalidate inventory list cache
        await cache.delete("nas:inventory:list:default")

        return nas

    # ------------------------------------------------------------------
    # Override UPDATE untuk deteksi rotate secret & rename nasname
    # ------------------------------------------------------------------

    async def update(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        db_obj: Nas,
        obj_in: NasUpdate | dict[str, Any],
        updated_by: str | None = None,
    ) -> Nas:
        """Update NAS with special detection for rotated secret.

        - If `secret` changed -> log event `secret_rotated` (without value).
        - If `nasname` changed -> log event `nasname_changed`.
        - Trigger Zabbix Sync if config changed.
        - Delegate rest to CRUDBase.update.
        """
        # Snapshot before update
        old_secret_present = bool(db_obj.secret)
        nasname_before = db_obj.nasname

        # Get new secret value (if in payload)
        if isinstance(obj_in, dict):
            payload: dict[str, Any] = dict(obj_in)
        else:
            payload = obj_in.model_dump(exclude_unset=True)

        # ============================================================
        # 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        # ============================================================
        # [DATE: 2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
        # CHANGE      : Discard read-mask sentinels from every NAS credential update path.
        # REASON      : Internal callers may pass raw dictionaries and bypass NasUpdate's Pydantic normalization.
        # RISK        : A round-tripped masked value could overwrite RADIUS or SNMP credentials and break polling.
        # MITIGATION  : Remove only the exact sentinel; explicit replacement values remain supported.
        # TESTING     : NAS service regression test plus focused schema and router security tests.
        # APPROVAL    : Pending security review.
        # REF         : NAS-SECURITY-CREDENTIAL-MASK-2026-08-21
        # ============================================================
        for credential_field in (
            "secret",
            "community",
            "snmp_auth_password",
            "snmp_priv_password",
        ):
            if payload.get(credential_field) == "********":
                del payload[credential_field]

        new_secret = payload.get("secret", None)

        # [UX] If secret is an empty string in an update, it means "no change"
        new_secret_value = (
            new_secret.get_secret_value()
            if hasattr(new_secret, "get_secret_value")
            else str(new_secret)
            if new_secret is not None
            else ""
        )
        if not new_secret_value:
            if "secret" in payload:
                del payload["secret"]
            new_secret = None

        secret_rotated = new_secret is not None and new_secret != db_obj.secret

        try:
            nas = await super().update(
                session,
                db_obj=db_obj,
                obj_in=payload,
                updated_by=updated_by,
            )
        except SAError as e:
            logger.exception(
                "nas.update.db_error",
                id=db_obj.id,
                nasname=db_obj.nasname,
                error=str(e),
            )
            msg = "Failed to update NAS in database."
            raise RuntimeError(msg) from e

        if secret_rotated:
            logger.info(
                "nas.secret_rotated",
                id=nas.id,
                nasname=nas.nasname,
                had_secret_before=old_secret_present,
                updated_by=updated_by,
            )

        if nas.nasname != nasname_before:
            logger.info(
                "nas.nasname_changed",
                id=nas.id,
                old_nasname=nasname_before,
                new_nasname=nas.nasname,
                updated_by=updated_by,
            )

        # [2026-05-16] Antigravity
        # CHANGE  : Triggered metadata and Zabbix sync on every update via unified helper.
        # REASON  : Ensures rotated secrets or changed SNMP versions propagate instantly to engines.
        await self._sync_to_external_engines(nas)

        # [2026-06-01] Codex
        # CHANGE  : Stop seeding deprecated telemetry:nas:*:state keys during NAS updates.
        # REASON  : Live telemetry now flows through canonical Rust-owned channels and interface hashes.
        # IMPACT  : NAS update flow and Redis legacy telemetry cleanup.
        # REF     : docs/architecture/inter_service_contracts.md

        # [PERF] Invalidate inventory list cache
        await cache.delete("nas:inventory:list:default")

        return nas

    async def remove(
        self,
        session: AsyncSession,
        *,
        id: Any,
        hard_delete: bool = False,
    ) -> Nas | None:
        """Override remove to cleanup Zabbix host."""
        obj = await session.get(self.model, id)
        if obj:
            if obj.is_monitored:
                # Cleanup external monitoring *before* or *after* DB delete?
                # Ideally via background job, but here inline for simplicity.
                if obj.zabbix_host_id:
                    await zabbix_rpc_service.delete_host(obj.zabbix_host_id)

            # [REDIS SYNC] Cleanup secret from Redis (Go Engine DB)
            await cache.delete(
                f"nas:secret:{obj.nasname}",
                db_index=settings.REDIS_DB_GO,
            )

            # [PERF] Invalidate inventory list cache
            await cache.delete("nas:inventory:list:default")

            # [POLLER SYNC] Cleanup metadata (DB 1)
            await cache.delete(f"nas:meta:{obj.id}", db_index=settings.REDIS_DB_GO)
            await cache.delete(
                f"nas:lookup:ip:{obj.nasname}",
                db_index=settings.REDIS_DB_GO,
            )
            await cache.delete(
                f"cniap:nas:lookup:ip:{obj.nasname}",
                db_index=settings.REDIS_DB,
            )
            await cache.srem(
                "cniap:nas:lookup:ips",
                obj.nasname,
                db_index=settings.REDIS_DB,
            )
            # [2026-06-01] Codex
            # CHANGE  : Remove only canonical Rust-owned telemetry channels on NAS deletion.
            # REASON  : Legacy telemetry keys are no longer part of the runtime contract.
            # IMPACT  : NAS deletion cleanup and Redis canonical channel hygiene.
            # REF     : docs/architecture/inter_service_contracts.md
            for channel in ("snmp", "icmp", "flow", "radius", "interfaces"):
                await cache.delete(
                    self._canonical_channel_key(int(obj.id), channel),
                    db_index=settings.REDIS_DB,
                )

            # ============================================================
            # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
            # ============================================================
            # [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE      : Reconcile active outage records when a NAS is soft-deleted.
            # REASON      : Monitoring excludes deleted NAS records, so open outages otherwise remain stale forever.
            # RISK        : Deletion and outage lifecycle state could diverge if they use separate transactions.
            # MITIGATION  : The outage closure is staged in this session and committed by the existing soft-delete transaction.
            # TESTING     : NAS service regression test validates the closed incident and append-only annotation.
            # APPROVAL    : Pending repository review.
            # REF         : NAS-OUTAGE-CLOSE-ON-SOFT-DELETE-2026-09-22
            # ============================================================
            if not hard_delete:
                from app.domains.observability.services.nas_outage_service import (
                    nas_outage_service,
                )

                closed_incidents = (
                    await nas_outage_service.close_incidents_for_nas_deletion(
                        int(obj.id),
                        session,
                    )
                )
                if closed_incidents:
                    logger.info(
                        "nas.remove.outage_incidents_closed",
                        nas_id=int(obj.id),
                        incidents_closed=closed_incidents,
                    )
        return await super().remove(session, id=id, hard_delete=hard_delete)

    async def get_diagnostics(
        self,
        session: AsyncSession,
        nas_id: int,
        hours: int = 24,
    ) -> dict[str, Any]:
        """[2026-05-08] Antigravity
        CHANGE  : Implemented multi-layered diagnostic fetch (L1 vs L2).
        REASON  : Provide NOC-grade correlation between physical infra and logical users.
        IMPACT  : NAS Control Center / Traffic Intelligence Chart.
        """
        from datetime import UTC, datetime, timedelta

        # [QUERY] TimescaleDB Diagnostic Fetch
        from app.domains.analytics.models.aggregation_models import AnalyticsHourlyUsage

        now = datetime.now(UTC)
        cutoff = now - timedelta(hours=hours)

        # 1. Layer 1 (Infrastructure) - raw SNMP bits/sec proxy from flow_stats
        # This table is populated by the Rust/Go engines.
        infra_query = text("""
            SELECT
                time_bucket('5 minutes', time) AS bucket,
                COALESCE(SUM(bytes) * 8 / 300, 0)::bigint AS bps_avg
            FROM flow_stats_1min
            WHERE device_id = :nas_id
              AND time >= :cutoff
            GROUP BY bucket
            ORDER BY bucket ASC
        """)

        # 2. Layer 2 (User) - RADIUS Accounting bits/sec
        user_query = (
            select(
                AnalyticsHourlyUsage.bucket,
                func.sum(
                    AnalyticsHourlyUsage.total_upload
                    + AnalyticsHourlyUsage.total_download,
                ).label("total_bytes"),
            )
            .where(
                AnalyticsHourlyUsage.nas_ip
                == (select(Nas.nasname).where(Nas.id == nas_id).scalar_subquery()),
            )
            .where(AnalyticsHourlyUsage.bucket >= cutoff)
            .group_by(AnalyticsHourlyUsage.bucket)
            .order_by(AnalyticsHourlyUsage.bucket.asc())
        )

        try:
            infra_res = await session.execute(
                infra_query,
                {"nas_id": nas_id, "cutoff": cutoff},
            )
            infra_data = [
                {"timestamp": row[0].isoformat(), "bps": int(row[1])}
                for row in infra_res.fetchall()
            ]

            user_res = await session.execute(user_query)
            user_data = [
                {
                    "timestamp": row[0].isoformat(),
                    "bps": int(row[1] * 8 / 3600),
                }  # Convert bytes/hour to bits/sec
                for row in user_res.fetchall()
            ]

            return {
                "nas_id": nas_id,
                "period_hours": hours,
                "layer1_infra": infra_data,
                "layer2_user": user_data,
                "data_source": "real" if (infra_data or user_data) else "empty",
            }
        except SAError as e:
            logger.warning("nas.diagnostics.query_failed", nas_id=nas_id, error=str(e))
            return {
                "nas_id": nas_id,
                "layer1_infra": [],
                "layer2_user": [],
                "error": str(e),
            }

    async def _sync_to_external_engines(self, nas: Nas) -> None:
        """[2026-05-16] Antigravity
        Sync NAS metadata to Redis (for Rust/Go Engines) and Zabbix (for Polling).
        """
        # [SECURITY] Decrypt community string for Engines (RAW required)

        raw_community = (
            field_encryption.decrypt(nas.community) if nas.community else "public"
        )

        # 1. Update Redis Secret (for RADIUS Auth)
        if nas.secret:
            secret_value = (
                nas.secret.get_secret_value()
                if hasattr(nas.secret, "get_secret_value")
                else str(nas.secret)
            )
            await cache.set(
                f"nas:secret:{nas.nasname}",
                secret_value,
                db_index=settings.REDIS_DB_GO,
            )

        # 2. Update Redis Metadata (for Rust/Go Engine Polling)
        snmp_ver = str(nas.snmp_version or "v2c").lower()
        # [2026-05-16] Antigravity
        # Protocol mappings for Go Engine / Zabbix compatibility
        # Auth: 0=MD5, 1=SHA1, 2=SHA224, 3=SHA256, 4=SHA384, 5=SHA512
        # Priv: 0=DES, 1=AES128, 2=AES192, 3=AES256
        auth_proto_map = {
            "MD5": 0,
            "SHA": 1,
            "SHA1": 1,
            "SHA224": 2,
            "SHA256": 3,
            "SHA384": 4,
            "SHA512": 5,
        }
        priv_proto_map = {"DES": 0, "AES": 1, "AES128": 1, "AES192": 2, "AES256": 3}

        meta_mapping = {
            "ip": nas.nasname,
            "community": raw_community,
            "snmp_version": snmp_ver,
        }
        if snmp_ver == "v3":
            meta_mapping.update(
                {
                    "snmp_security_name": nas.snmp_security_name or "",
                    "snmp_auth_protocol": auth_proto_map.get(
                        str(nas.snmp_auth_protocol),
                        1,
                    ),
                    "snmp_auth_password": field_encryption.decrypt(
                        nas.snmp_auth_password,
                    )
                    if nas.snmp_auth_password
                    else "",
                    "snmp_priv_protocol": priv_proto_map.get(
                        str(nas.snmp_priv_protocol),
                        1,
                    ),
                    "snmp_priv_password": field_encryption.decrypt(
                        nas.snmp_priv_password,
                    )
                    if nas.snmp_priv_password
                    else "",
                },
            )

        await cache.hset(
            f"nas:meta:{nas.id}",
            mapping=meta_mapping,
            db_index=settings.REDIS_DB_GO,
        )

        # 3. Update Reverse Lookup
        # [2026-05-17] engineer@sistem.id
        # CHANGE  : Store nas.id as raw integer rather than string representation
        # REASON  : Rust cache.get expects a raw JSON integer when fetching i32; string causes Deserialization Error
        # IMPACT  : nas_service.py, rust_engine lookup
        # REF     : none
        await cache.set(
            f"nas:lookup:ip:{nas.nasname}",
            nas.id,
            ttl=None,
            db_index=settings.REDIS_DB_GO,
        )
        # [2026-05-31] Codex
        # CHANGE  : Dual-write the cluster-ready DB0 reverse lookup during cutover.
        # REASON  : Rust flow and accounting attribution must work immediately while Go legacy lookup remains readable.
        # IMPACT  : NAS create/update synchronization and Redis DB0 namespace migration.
        # REF     : NAS-REDIS-CHANNEL-OWNERSHIP
        await cache.set(
            f"cniap:nas:lookup:ip:{nas.nasname}",
            nas.id,
            ttl=None,
            db_index=settings.REDIS_DB,
        )
        await cache.sadd(
            "cniap:nas:lookup:ips",
            nas.nasname,
            db_index=settings.REDIS_DB,
        )

        # 4. Sync to Zabbix (via Go Engine RPC)
        if nas.is_monitored:
            host_spec = {
                "host": nas.nasname,
                "name": nas.shortname or nas.nasname,
                "ip": nas.nasname,
                "port": 161,
                "community": raw_community,
                "snmp_version": snmp_ver,
                "groups": ["NAS", nas.type_.value if nas.type_ else "Other"],
                "templates": ["Network Generic Device by SNMP"],
            }
            if snmp_ver == "v3":
                # [DATE: 2026-08-17] [Antigravity]
                # CHANGE  : Map SNMPv3 auth/priv protocol strings to integer constants for Zabbix RPC sync.
                # REASON  : Prevent json unmarshal errors on Go Engine (cannot unmarshal string into int).
                # IMPACT  : Zero error sync when provisioning/updating SNMPv3 NAS devices.
                # REF     : ZABBIX-SNMPV3-PAYLOAD-FIX
                host_spec.update(
                    {
                        "snmp_security_name": nas.snmp_security_name or "",
                        "snmp_auth_protocol": auth_proto_map.get(
                            str(nas.snmp_auth_protocol).upper(),
                            1,
                        )
                        if nas.snmp_auth_protocol
                        else 1,
                        "snmp_auth_password": field_encryption.decrypt(
                            nas.snmp_auth_password,
                        )
                        if nas.snmp_auth_password
                        else "",
                        "snmp_priv_protocol": priv_proto_map.get(
                            str(nas.snmp_priv_protocol).upper(),
                            1,
                        )
                        if nas.snmp_priv_protocol
                        else 1,
                        "snmp_priv_password": field_encryption.decrypt(
                            nas.snmp_priv_password,
                        )
                        if nas.snmp_priv_password
                        else "",
                    },
                )
            await zabbix_rpc_service.sync_hosts([host_spec])

            # [2026-05-17] engineer@sistem.id
            # CHANGE  : Trigger Zabbix dynamic template cache sync for the Rust SNMP Engine.
            # REASON  : Ensures the Rust Engine poller instantly receives updated MIB/OID schema definitions.
            # IMPACT  : nas_service, Redis DB 2 template cache
            # REF     : none
            await self.sync_zabbix_template_to_redis(nas)

    async def sync_zabbix_template_to_redis(self, nas: Nas) -> bool:
        """Fetch SNMP item mappings/OIDs from Zabbix and cache in Redis DB0.

        [2026-05-17] engineer@sistem.id
        CHANGE  : Implemented Zabbix templates extraction and Redis schema caching for the Rust Engine.
        REASON  : SNMP polling is fully executed by the native Rust Engine which loads dynamic OIDs from the shared canonical Redis namespace.
        IMPACT  : nas_service, Redis DB0 schema cache, Rust Engine poller loop
        REF     : NAS-REDIS-DB0-CANONICAL-2026-08-27
        """
        from app.domains.observability.services.zabbix_service import zabbix_service

        try:
            # [2026-05-18] engineer@sistem.id
            # CHANGE  : Corrected typo calling get_host_by_ip from zabbix_service to zabbix_service.client.
            # REASON  : ZabbixIntegrationService does not directly define get_host_by_ip, which is present on the underlying client ZabbixClient. Fixing this enables dynamic Redis schema sync.
            # IMPACT  : sync_zabbix_template_to_redis
            # REF     : none
            host = await zabbix_service.client.get_host_by_ip(nas.nasname)
            if not host:
                logger.warning(
                    "nas.sync_zabbix_template.host_not_found",
                    nasname=nas.nasname,
                )
                return False

            # 2. Retrieve all active items for the host
            items = await zabbix_service.client.get_items(host["hostid"])
            if not items:
                logger.warning(
                    "nas.sync_zabbix_template.no_items_found",
                    hostid=host["hostid"],
                )
                return False

            # 3. Filter for SNMP-capable items having simple GET OIDs
            # [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE  : Exclude walk OIDs from Redis schema to prevent SNMP poller overload.
            # REASON  : Walk OIDs produce 50+ extracted OIDs per poll cycle. The Rust poller
            #           sends OIDs in small batches; walk-heavy schemas cause timeouts and
            #           missing cpu/temperature metrics on affected NAS.
            # IMPACT  : Redis telemetry schema contract, Rust SNMP poll batch size.
            # REF     : NAS-WALK-FILTER-2026-07-06
            snmp_schema = []
            for item in items:
                oid = item.get("snmp_oid")
                if oid and oid.strip():
                    oid_val = oid.strip()
                    if oid_val.lower().startswith(
                        "walk[",
                    ) or oid_val.lower().startswith("walk("):
                        continue
                    snmp_schema.append(
                        {
                            "itemid": item["itemid"],
                            "name": item["name"],
                            "key": item["key_"],
                            "oid": oid_val,
                            "units": item.get("units", ""),
                        },
                    )

            if snmp_schema:
                # [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Persist the Rust SNMP schema without expiry in canonical DB0.
                # REASON  : Rust resolves dynamic OIDs from DB0; legacy DB1/DB2
                #           copies created logical-DB drift and fail on Redis Cluster.
                # IMPACT  : FastAPI Zabbix sync, Redis schema contract, Rust SNMP telemetry.
                # REF     : NAS-REDIS-DB0-CANONICAL-2026-08-27
                schema_key = f"telemetry:nas:{nas.id}:schema"
                await cache.set(
                    schema_key,
                    snmp_schema,  # cache.set automatically handles JSON serialization
                    ttl=None,
                    db_index=settings.REDIS_DB,
                )
                logger.info(
                    "nas.sync_zabbix_template.success",
                    nas_id=nas.id,
                    items_count=len(snmp_schema),
                )
                return True

        except Exception as e:
            logger.exception(
                "nas.sync_zabbix_template.failed",
                nas_id=nas.id,
                error=str(e),
            )
        return False


nas_service = NasService(Nas)
