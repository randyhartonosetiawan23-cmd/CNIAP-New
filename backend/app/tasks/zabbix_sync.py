from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.observability.models.monitoring_model import (
    DeviceMetrics,
    DeviceStatus,
)
from app.domains.observability.services.zabbix_service import ZabbixClient
from app.domains.radius.models import Nas, RadAcct

logger = get_logger("tasks.zabbix")


# ==============================================================================
# KONFIGURASI KUNCI METRIK ZABBIX
# ==============================================================================
#
# Beberapa perangkat menggunakan nama interface yang berbeda pada template Zabbix
# mereka (MikroTik: ether1, Cisco: GigabitEthernet0/0, Ruijie: ge-0/0/0).
# Strategi: request SEMUA kunci yang diketahui, lalu ambil yang tersedia.
#
# Kunci CPU dan Memori relatif standar di Template Linux, Template Network Device, dll.
ZABBIX_METRIC_KEYS: list[str] = [
    # CPU Usage
    "system.cpu.util",
    "system.cpu.load[percpu,avg1]",
    "system.cpu.load[all,avg1]",
    "hrProcessorLoad.1",
    "ssCpuUser.0",
    "ssCpuSystem.0",
    "ssCpuIdle.0",
    # Memory
    "vm.memory.utilization",
    "vm.memory.used.percentage",
    "vm.memory.util[memoryUsedPercentage.Memory]",
    "vm.memory.size[available]",
    "vm.memory.size[total]",
    # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Remove fixed hrStorage index 1 from Zabbix observer requests.
    # REASON  : HOST-RESOURCES indices are device-owned; Rust now publishes
    #           typed, allocation-unit-aware memory/storage after discovery.
    # IMPACT  : Zabbix metric observer no longer requests a false table row.
    # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    # Uptime
    "system.uptime",
    "system.net.uptime[sysUpTime.0]",
    "system.hw.uptime[hrSystemUptime.0]",
    "sysUpTimeInstance",
    "hrSystemUptime.0",
    # Traffic (Discovery fallbacks)
    "net.if.in[ether1]",
    "net.if.out[ether1]",
    "net.if.in[ifHCInOctets.1]",
    "net.if.out[ifHCOutOctets.1]",
    "net.if.in[ifInOctets.1]",
    "net.if.out[ifOutOctets.1]",
    "net.if.in[eth0]",
    "net.if.out[eth0]",
]


def _extract_interface_bytes(
    host_metrics: dict[str, float],
    direction: str,  # "in" or "out"
) -> int:
    """Extract total traffic bytes from host_metrics using a priority-ordered
    list of possible Zabbix interface item keys.

    Returns the first non-zero value found, or 0 if none match.
    This handles the variance in interface naming across MikroTik, Cisco,
    Ruijie, and generic Linux templates.
    """
    # Priority order: prefer ether1 (WAN) > ifHCInOctets > ether0 > eth0 > eth1
    interface_candidates = [
        "ether1",
        "ifHCInOctets.1",
        "ether0",
        "eth0",
        "eth1",
        "bond0",
    ]
    for iface in interface_candidates:
        key = f"net.if.{direction}[{iface}]"
        val = host_metrics.get(key, 0)
        if val and val > 0:
            return int(val)
    return 0


def _extract_cpu_percent(
    host_metrics: dict[str, float],
) -> float | None:
    """Extract CPU percent, trying multiple possible Zabbix item keys.

    If no aggregate key is found, attempts to average individual processor loads
    (common for MikroTik/SNMP templates).
    """
    # 1. Try known aggregate keys
    for key in (
        "system.cpu.util",
        "system.cpu.load[percpu,avg1]",
        "system.cpu.load[all,avg1]",
        "hrProcessorLoad.1",
    ):
        val = host_metrics.get(key)
        if val is not None:
            return float(val)

    # 2. Try to average individual cores (hrProcessorLoad.X)
    core_loads = [v for k, v in host_metrics.items() if "hrProcessorLoad" in k]
    if core_loads:
        return sum(core_loads) / len(core_loads)

    # 3. Fallback to core 1 specifically if search failed
    for key in ("system.cpu.util[hrProcessorLoad.1]", "hrProcessorLoad.1"):
        val = host_metrics.get(key)
        if val is not None:
            return float(val)

    return None


def _extract_memory_percent(
    host_metrics: dict[str, float],
) -> float | None:
    """Extract memory utilization percent, trying multiple possible Zabbix item keys."""
    for key in (
        "vm.memory.utilization",
        "vm.memory.used.percentage",
        "vm.memory.util[memoryUsedPercentage.Memory]",
    ):
        val = host_metrics.get(key)
        if val is not None:
            return float(val)
    return None


# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Make Zabbix status synchronization observer-only and match hosts by SNMP interface IP before stored host ID.
# REASON      : Stale host IDs plus an invalid host-level availability field overwrite Rust-owned reachability and make healthy NAS rows oscillate offline.
# RISK        : Zabbix can no longer change authoritative online/SNMP freshness fields; consumers must use Rust telemetry for those states.
# MITIGATION  : Zabbix interface availability remains in DeviceStatus.metrics for diagnostics; revert this commit to restore the prior writer behavior.
# TESTING     : Regression tests cover stale-ID/IP matching and preservation of Rust-owned status fields.
# APPROVAL    : Pending reviewer approval.
# REF         : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
# ============================================================
def _select_main_snmp_interface(zabbix_host: dict[str, Any]) -> dict[str, Any]:
    """Return the primary SNMP interface, then a safe generic fallback."""
    interfaces = zabbix_host.get("interfaces", [])
    if not isinstance(interfaces, list) or not interfaces:
        return {}

    return next(
        (
            interface
            for interface in interfaces
            if str(interface.get("type")) == "2" and str(interface.get("main")) == "1"
        ),
        next(
            (
                interface
                for interface in interfaces
                if str(interface.get("type")) == "2"
            ),
            next(
                (
                    interface
                    for interface in interfaces
                    if str(interface.get("main")) == "1"
                ),
                interfaces[0],
            ),
        ),
    )


def _match_nas_to_zabbix_host(
    local_nas_list: list[Nas],
    zabbix_host: dict[str, Any],
) -> tuple[Nas | None, dict[str, Any], str | None]:
    """Match corroborated live identity, then use a non-conflicting stored ID."""
    interface = _select_main_snmp_interface(zabbix_host)
    zabbix_ip = str(interface.get("ip") or "").strip()
    zabbix_name = str(zabbix_host.get("host") or zabbix_host.get("name") or "")
    zabbix_id = str(zabbix_host.get("hostid") or "")

    def match_address(value: str) -> Nas | None:
        if not value:
            return None
        return next(
            (
                nas
                for nas in local_nas_list
                if nas.nasname == value or (nas.aliases and value in nas.aliases)
            ),
            None,
        )

    ip_match = match_address(zabbix_ip)
    name_match = match_address(zabbix_name)
    id_match = next(
        (
            nas
            for nas in local_nas_list
            if zabbix_id and nas.zabbix_host_id == zabbix_id
        ),
        None,
    )

    if ip_match:
        if id_match and id_match is not ip_match and name_match is not ip_match:
            return None, interface, "identity_conflict"
        return ip_match, interface, "ip"

    if name_match:
        if id_match and id_match is not name_match:
            return None, interface, "identity_conflict"
        return name_match, interface, "hostname"

    if id_match:
        return id_match, interface, "hostid"

    return None, interface, None


def _update_zabbix_observer_metadata(
    device_status: DeviceStatus,
    zabbix_host: dict[str, Any],
    interface: dict[str, Any],
    mac_address: str,
) -> None:
    """Update diagnostic metadata without touching Rust-owned status fields."""
    inventory = zabbix_host.get("inventory", {})
    if not isinstance(inventory, dict):
        inventory = {}

    metrics = (
        dict(device_status.metrics) if isinstance(device_status.metrics, dict) else {}
    )
    metrics.update(
        {
            "zabbix_host_id": str(zabbix_host.get("hostid") or ""),
            "zabbix_interface_available": str(interface.get("available") or "0"),
            "zabbix_error": str(interface.get("error") or ""),
            "zabbix_errors_from": str(interface.get("errors_from") or "0"),
            "zabbix_disable_until": str(interface.get("disable_until") or "0"),
            "os": inventory.get("os", ""),
            "hardware": inventory.get("hardware", ""),
            "mac_address": mac_address,
        },
    )
    device_status.metrics = metrics
    if mac_address:
        device_status.mac_address = mac_address


@broker.task(
    task_name="observability.sync_zabbix_status",
    schedule=[
        {
            "cron": "*/5 * * * *",  # Every 5 minutes
            "labels": {"description": "Sync Zabbix Host Status"},
        },
    ],
)
async def sync_zabbix_status_task() -> dict[str, Any]:
    """Sync Zabbix observer metadata without owning reachability state.

    1. Fetch all hosts from Zabbix.
    2. Match with local NAS devices by SNMP interface IP.
    3. Reconcile Zabbix identity and observer metadata.
    4. Preserve Rust-owned DeviceStatus status and freshness fields.
    """
    logger.info("observability.sync_zabbix.start")
    start_time = datetime.now(UTC)

    # Initialize Zabbix Client
    zabbix = ZabbixClient()

    stats = {
        "processed": 0,
        "matched": 0,
        "updated": 0,
        "errors": 0,
        "linked": 0,
    }

    try:
        # 1. Fetch from Zabbix
        # We need extended info (availability, error)
        z_hosts = await zabbix.get_hosts_extended(limit=1000)
        logger.info("observability.sync_zabbix.fetched", count=len(z_hosts))

        async with get_async_session() as session:
            # 2. Fetch Local NAS devices
            # Ideally we cache this mapping, but for <1000 devices, full fetch is acceptable
            local_nas_list = list(
                (await session.execute(select(Nas))).scalars().all(),
            )

            # 3. Process Zabbix Hosts
            for z_host in z_hosts:
                stats["processed"] += 1

                z_id = z_host["hostid"]
                z_name = z_host["name"]
                matched_nas, main_if, match_basis = _match_nas_to_zabbix_host(
                    local_nas_list,
                    z_host,
                )
                z_ip = str(main_if.get("ip") or "")

                if not matched_nas:
                    logger.info(
                        "observability.sync_zabbix.no_match",
                        z_id=z_id,
                        z_name=z_name,
                        z_ip=z_ip,
                        match_basis=match_basis,
                    )
                    continue

                if matched_nas:
                    stats["matched"] += 1

                    # Link if missing
                    if matched_nas.zabbix_host_id != z_id:
                        matched_nas.zabbix_host_id = z_id
                        session.add(matched_nas)
                        stats["linked"] += 1

                    # Update DeviceStatus
                    # Check if exists
                    d_status = (
                        (
                            await session.execute(
                                select(DeviceStatus).where(
                                    DeviceStatus.nas_id == matched_nas.id,
                                ),
                            )
                        )
                        .scalars()
                        .first()
                    )

                    if not d_status:
                        logger.info(
                            "observability.sync_zabbix.status_missing",
                            nas_id=matched_nas.id,
                            zabbix_host_id=z_id,
                        )
                        continue

                    # Metrics from inventory or error
                    inventory = z_host.get("inventory", {})
                    if isinstance(inventory, list):
                        inventory = {}
                    mac_addr = inventory.get("macaddress_a", "") or inventory.get(
                        "macaddress_b",
                        "",
                    )

                    _update_zabbix_observer_metadata(
                        d_status,
                        z_host,
                        main_if,
                        mac_addr,
                    )

                    # Sync MAC back to Nas extra_data for frontend immediate use
                    if mac_addr:
                        current_extra = (
                            dict(matched_nas.extra_data)
                            if matched_nas.extra_data
                            else {}
                        )
                        current_extra["mac_address"] = mac_addr
                        matched_nas.extra_data = current_extra
                        session.add(matched_nas)

                    session.add(d_status)
                    stats["updated"] += 1
                    logger.info(
                        "observability.sync_zabbix.matched",
                        nas_id=matched_nas.id,
                        zabbix_host_id=z_id,
                        zabbix_ip=z_ip,
                        match_basis=match_basis,
                        interface_available=main_if.get("available"),
                    )

            await session.commit()

    except Exception:
        logger.exception("observability.sync_zabbix.failed")
        stats["errors"] += 1
        raise
    finally:
        await zabbix.close()

    total_duration = (datetime.now(UTC) - start_time).total_seconds()
    logger.info("observability.sync_zabbix.completed", duration=total_duration, **stats)

    return {"status": "success", "duration": total_duration, "stats": stats}


# [2026-05-18] engineer@sistem.id
# CHANGE  : Corrected deprecation comment to refer to the Rust Engine instead of the Go Engine.
# REASON  : Active SNMP polling and telemetry collection is handled by the high-performance Rust Engine, which pushes data to Zabbix.
# IMPACT  : observability.sync_zabbix_metrics (comments only)
# REF     : none
@broker.task(
    task_name="observability.sync_zabbix_metrics",
    # [2026-05-18] engineer@sistem.id
    # DEPRECATED: SNMP polling moved to high-performance Rust Engine for 30s updates (Rust pushes to RabbitMQ/Zabbix).
    # schedule=[
    #     {
    #         "cron": "*/1 * * * *",  # Every minute
    #         "labels": {"description": "Collect Zabbix Device Metrics for ML Pipeline"},
    #     },
    # ],
)
async def sync_zabbix_metrics_task() -> dict[str, Any]:
    """Collect latest Zabbix host metrics and persist them to `DeviceMetrics`.

    Extracts CPU load, memory utilization, interface traffic, and uptime from
    Zabbix via `item.get` for all NAS devices already linked to a Zabbix host.

    [ML] Supplies consistent time-series feature data to the nightly
    IsolationForest/LSTM training pipeline in `MLTrainingService._collect_traffic_data`.

    Returns:
        Summary dict with counts of how many hosts were processed/persisted.

    """
    logger.info("observability.sync_zabbix_metrics.start")
    start_time = datetime.now(UTC)

    stats: dict[str, int] = {"processed": 0, "persisted": 0, "skipped": 0, "errors": 0}

    zabbix = ZabbixClient()

    try:
        async with get_async_session() as session:
            # 1. Fetch all NAS devices that are linked to a Zabbix host
            result = await session.execute(
                select(Nas).where(Nas.zabbix_host_id.is_not(None)),  # type: ignore[arg-type]
            )
            linked_nas: list[Nas] = list(result.scalars().all())

            if not linked_nas:
                logger.info("observability.sync_zabbix_metrics.no_linked_nas")
                return {
                    "status": "skipped",
                    "reason": "No NAS devices linked to Zabbix hosts",
                }

            host_ids = [str(nas.zabbix_host_id) for nas in linked_nas]
            logger.info(
                "observability.sync_zabbix_metrics.fetching",
                host_count=len(host_ids),
            )

            # 2. Bulk-fetch latest metric values from Zabbix for all known hosts
            metrics_map = await zabbix.get_latest_metrics_bulk(
                host_ids,
                ZABBIX_METRIC_KEYS,
            )

            # 3. [BATCH] Fetch all active session counts in one query
            all_nas_names = set()
            for nas in linked_nas:
                all_nas_names.add(nas.nasname)
                if nas.aliases:
                    all_nas_names.update(nas.aliases)

            session_counts_result = await session.execute(
                select(RadAcct.nasipaddress, func.count())
                .where(
                    RadAcct.nasipaddress.in_(list(all_nas_names)),
                    RadAcct.acctstoptime.is_(None),
                )
                .group_by(RadAcct.nasipaddress),
            )
            raw_session_counts = {row[0]: row[1] for row in session_counts_result.all()}

            # 4. [BATCH] Pre-fetch all DeviceStatus records
            status_result = await session.execute(
                select(DeviceStatus).where(
                    DeviceStatus.nas_id.in_([n.id for n in linked_nas]),
                ),
            )
            status_map = {s.nas_id: s for s in status_result.scalars().all()}

            # 5. For each NAS, build a DeviceMetrics record from the snapshot
            for nas in linked_nas:
                stats["processed"] += 1
                z_id = str(nas.zabbix_host_id)
                host_metrics = metrics_map.get(z_id, {})

                if not host_metrics:
                    stats["skipped"] += 1
                    logger.debug(
                        "observability.sync_zabbix_metrics.no_data",
                        nas_id=nas.id,
                        zabbix_id=z_id,
                    )
                    continue

                try:
                    cpu_percent = _extract_cpu_percent(host_metrics)
                    memory_percent = _extract_memory_percent(host_metrics)
                    bytes_in = _extract_interface_bytes(host_metrics, "in")
                    bytes_out = _extract_interface_bytes(host_metrics, "out")

                    # Extract uptime, trying multiple keys
                    uptime_seconds = 0
                    for u_key in (
                        "system.uptime",
                        "system.net.uptime[sysUpTime.0]",
                        "system.hw.uptime[hrSystemUptime.0]",
                        "sysUpTimeInstance",
                        "hrSystemUptime.0",
                    ):
                        u_val = host_metrics.get(u_key)
                        if u_val is not None:
                            uptime_seconds = int(u_val)
                            break

                    record = DeviceMetrics(
                        time=datetime.now(UTC),
                        device_id=nas.id,  # type: ignore[arg-type]
                        device_ip=nas.nasname,
                        bytes_in=bytes_in,
                        bytes_out=bytes_out,
                        packets_in=0,  # Not tracked via this sync path
                        packets_out=0,
                        speed_in=0,  # Instantaneous speed not available from item.get
                        speed_out=0,
                        cpu_percent=cpu_percent,
                        memory_percent=memory_percent,
                        uptime_seconds=uptime_seconds,
                        extra={
                            "zabbix_host_id": z_id,
                            "source": "zabbix_sync",
                            # Raw key → value dump for full fidelity / ML forensics
                            "raw_metrics": dict(host_metrics),
                        },
                    )
                    session.add(record)
                    stats["persisted"] += 1

                    # [RADIUS] Combine session counts from primary IP and aliases
                    active_sessions = raw_session_counts.get(nas.nasname, 0)
                    for alias in nas.aliases or []:
                        active_sessions += raw_session_counts.get(alias, 0)

                    # [UI INTEGRATION] Update Nas extra_data for frontend cards
                    # [CATEGORIZATION] Separate SNMP and RADIUS as requested by user
                    current_extra = dict(nas.extra_data) if nas.extra_data else {}

                    snmp_data = {
                        "cpu_usage": round(float(cpu_percent), 2)
                        if cpu_percent is not None
                        else 0,
                        "memory_usage": round(float(memory_percent), 2)
                        if memory_percent is not None
                        else 0,
                        "uptime_seconds": uptime_seconds,
                    }

                    current_extra.update(
                        {
                            "snmp": snmp_data,
                            "radius": {
                                "active_sessions": int(active_sessions),
                                "last_accounting_sync": datetime.now(UTC).isoformat(),
                            },
                            "last_sync": datetime.now(UTC).isoformat(),
                            # Legacy keys preserved for backward compatibility during transition
                            "cpu_usage": snmp_data["cpu_usage"],
                            "memory_usage": snmp_data["memory_usage"],
                            "active_sessions": int(active_sessions),
                        },
                    )
                    nas.extra_data = current_extra
                    session.add(nas)

                    # [STATUS CACHE] Update DeviceStatus for quick health ribbon access
                    d_status = status_map.get(nas.id)
                    if not d_status:
                        d_status = DeviceStatus(nas_id=nas.id)

                    d_status.cpu_percent = cpu_percent
                    d_status.memory_percent = memory_percent
                    d_status.uptime_seconds = uptime_seconds
                    d_status.traffic_in_bps = bytes_in
                    d_status.traffic_out_bps = bytes_out
                    d_status.last_seen = datetime.now(UTC)
                    d_status.is_online = True  # If we got metrics, it's online
                    session.add(d_status)

                    # [2026-06-01] Codex
                    # CHANGE  : Remove legacy telemetry:nas:*:state writes from Zabbix sync.
                    # REASON  : Rust now owns the canonical NAS telemetry channels and overlay state.
                    # IMPACT  : Zabbix sync no longer mutates the deprecated telemetry cache.
                    # REF     : docs/architecture/inter_service_contracts.md

                except Exception as e:
                    stats["errors"] += 1
                    logger.warning(
                        "observability.sync_zabbix_metrics.record_failed",
                        nas_id=nas.id,
                        error=str(e),
                    )

            await session.commit()

            # [PERF] Invalidate inventory list cache so dashboard sees new telemetry immediately
            await cache.delete("nas:inventory:list:default")

    except Exception:
        logger.exception("observability.sync_zabbix_metrics.failed")
        stats["errors"] += 1
    finally:
        await zabbix.close()

    total_duration = (datetime.now(UTC) - start_time).total_seconds()
    logger.info(
        "observability.sync_zabbix_metrics.completed",
        duration=total_duration,
        **stats,
    )

    return {"status": "success", "duration": total_duration, "stats": stats}


@broker.task(
    task_name="observability.register_infrastructure",
    schedule=[
        {
            "cron": "0 0 * * *",  # Daily at midnight
            "labels": {"description": "Auto-Register CNIAP Infrastructure in Zabbix"},
        },
    ],
)
async def register_infrastructure_task() -> dict[str, Any]:
    """Automated Infrastructure Registration Task.

    Ensures that Backend, DB, Redis, and RabbitMQ are registered in Zabbix
    with proper templates and groups.
    """
    logger.info("observability.register_infrastructure.start")
    from app.domains.observability.services.zabbix_service import (
        ZabbixIntegrationService,
    )

    service = ZabbixIntegrationService()
    try:
        results = await service.register_core_infrastructure()
        logger.info("observability.register_infrastructure.completed", **results)
        return results
    except Exception:
        logger.exception("observability.register_infrastructure.failed")
        raise
