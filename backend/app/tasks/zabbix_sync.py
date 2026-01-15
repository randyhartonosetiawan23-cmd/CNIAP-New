from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlmodel import select
from structlog import get_logger

from app.core.db import get_async_session
from app.core.taskiq_broker import broker
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.observability.services.zabbix_service import ZabbixClient
from app.domains.radius.models import Nas

logger = get_logger("tasks.zabbix")


@broker.task(
    task_name="observability.sync_zabbix_status",
    schedule=[
        {
            "cron": "*/5 * * * *",  # Every 5 minutes
            "labels": {"description": "Sync Zabbix Host Status"},
        }
    ],
)
async def sync_zabbix_status_task() -> dict[str, Any]:
    """
    Sync Zabbix Host Status to Local DB (DeviceStatus).

    1. Fetch all hosts from Zabbix.
    2. Match with local NAS devices by IP or Hostname.
    3. Create/Update DeviceStatus records.
    4. Link Zabbix Host ID to NAS if missing.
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
            local_nas_list = (await session.execute(select(Nas))).scalars().all()

            # 3. Process Zabbix Hosts
            for z_host in z_hosts:
                stats["processed"] += 1

                z_id = z_host["hostid"]
                z_name = z_host["name"]
                z_ip = ""  # Default empty

                # Extract main interface IP
                interfaces = z_host.get("interfaces", [])
                if interfaces:
                    # Prefer agent or SNMP interface
                    main_if = next(
                        (i for i in interfaces if i.get("main") == "1"), interfaces[0]
                    )
                    z_ip = main_if.get("ip", "")

                # Match Logic
                matched_nas: Nas | None = None

                # Match by Zabbix ID (Best)
                matched_nas = next(
                    (n for n in local_nas_list if n.zabbix_host_id == z_id), None
                )

                # Match by IP (Second Best)
                if not matched_nas and z_ip:
                    matched_nas = next(
                        (n for n in local_nas_list if n.nasname == z_ip), None
                    )

                # Match by Hostname (Fallback)
                if not matched_nas:
                    matched_nas = next(
                        (n for n in local_nas_list if n.nasname == z_name), None
                    )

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
                                    DeviceStatus.nas_id == matched_nas.id
                                )
                            )
                        )
                        .scalars()
                        .first()
                    )

                    if not d_status:
                        d_status = DeviceStatus(nas_id=matched_nas.id)

                    # Map Zabbix Status
                    # available: 1=Available, 2=Unavailable
                    is_online = str(z_host.get("available")) == "1"

                    d_status.is_online = is_online
                    d_status.last_seen = datetime.now(UTC)

                    # Metrics from inventory or error
                    d_status.metrics = {
                        "zabbix_error": z_host.get("error", ""),
                        "os": z_host.get("inventory", {}).get("os", ""),
                        "hardware": z_host.get("inventory", {}).get("hardware", ""),
                    }

                    session.add(d_status)
                    stats["updated"] += 1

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
