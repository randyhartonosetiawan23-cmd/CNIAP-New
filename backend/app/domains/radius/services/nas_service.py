import asyncio
import secrets
import string
from datetime import UTC, datetime
from ipaddress import AddressValueError, ip_address
from typing import TYPE_CHECKING, Any

from sqlalchemy import func, or_, text
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.observability.services.zabbix_rpc_service import zabbix_rpc_service
from app.domains.radius.models.radius_models import Nas
from app.domains.radius.schemas.nas import NasCreate, NasUpdate
from app.domains.topology.models.topology import Rack, Site
from app.security.encryption import field_encryption
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.nas")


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

        return await self._overlay_telemetry(row["Nas"], row, session=session)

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
        tasks = [
            self._overlay_telemetry(row["Nas"], row, session=session) for row in rows
        ]
        items = list(await asyncio.gather(*tasks))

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

        online = 0
        offline = 0
        degraded = 0
        sessions = 0
        traffic_in = 0
        traffic_out = 0
        total_latency = 0.0
        latency_count = 0

        if monitored_ids and cache.redis:
            # 2. Query telemetry cache from DB2 (Rust Engine primary) in bulk using Redis Pipeline
            try:
                # Get a dedicated target client for DB 2
                target_redis_db2 = await cache._get_target_redis(settings.REDIS_DB_RUST)
                target_redis_db1 = await cache._get_target_redis(settings.REDIS_DB_GO)

                if target_redis_db2:
                    keys = [f"telemetry:nas:{nid}:state" for nid in monitored_ids]
                    # We can use Pipeline or simple MGET
                    import json

                    # Fetch from Rust DB (DB 2) first
                    vals_db2 = await target_redis_db2.mget(keys)

                    # Fetch from Go DB (DB 1) for those missing in DB 2
                    db1_fallback_keys = []
                    db1_fallback_indices = []

                    for idx, val in enumerate(vals_db2):
                        if not val:
                            db1_fallback_keys.append(keys[idx])
                            db1_fallback_indices.append(idx)

                    vals_db1 = []
                    if db1_fallback_keys and target_redis_db1:
                        vals_db1 = await target_redis_db1.mget(db1_fallback_keys)

                    # [2026-05-18] engineer@sistem.id
                    # CHANGE  : Added strict=True to zip() call
                    # REASON  : Comply with ruff B905 lint check to prevent potential mismatch in telemetry fallback merges
                    # IMPACT  : Redis telemetry aggregation fallback phase
                    # REF     : none
                    # Merge DB1 fallbacks back into the main list
                    merged_vals = list(vals_db2)
                    for fallback_idx, val in zip(
                        db1_fallback_indices, vals_db1, strict=True,
                    ):
                        merged_vals[fallback_idx] = val

                    # Process telemetry dicts
                    for val_str in merged_vals:
                        if not val_str:
                            offline += 1
                            continue

                        try:
                            tel = json.loads(val_str)
                            if not isinstance(tel, dict):
                                offline += 1
                                continue

                            is_online = bool(tel.get("is_online", False))
                            if is_online:
                                online += 1
                            else:
                                offline += 1

                            latency = float(tel.get("latency_ms") or 0.0)
                            if is_online and latency > 0:
                                total_latency += latency
                                latency_count += 1
                                if latency > 100:
                                    degraded += 1

                            sessions += int(
                                tel.get("active_sessions")
                                or tel.get("active_clients")
                                or 0,
                            )
                            traffic_in += int(tel.get("traffic_in_bps") or 0)
                            traffic_out += int(tel.get("traffic_out_bps") or 0)
                        except Exception:
                            offline += 1

                # Close temp connections if created
                if target_redis_db2 is not cache.redis and target_redis_db2 is not None:
                    await target_redis_db2.close()
                if target_redis_db1 is not cache.redis and target_redis_db1 is not None:
                    await target_redis_db1.close()
            except Exception as e:
                logger.exception("nas.telemetry_summary.redis_failed", error=str(e))
                # Fallback to DB stats
                pass

        # 3. Calculate Availability SLA
        availability = (
            (online / monitored_count * 100) if monitored_count > 0 else 100.0
        )
        avg_latency = (total_latency / latency_count) if latency_count > 0 else 0.0

        # Calculate offline if Redis had issues
        if offline == 0 and online == 0 and monitored_count > 0:
            offline = monitored_count

        return {
            "total": total,
            "online": online,
            "offline": offline,
            "degraded": degraded,
            "sessions": sessions,
            "traffic_in_bps": traffic_in,
            "traffic_out_bps": traffic_out,
            "average_latency_ms": round(avg_latency, 2),
            "availability_pct": round(availability, 2),
            "failed_auth": 0,
        }

    async def _overlay_telemetry(
        self,
        nas_obj: Nas,
        row: Any,
        session: AsyncSession | None = None,
        force_assets: bool = False,
    ) -> Nas:
        """Helper to overlay Redis and DB telemetry onto a Nas object.

        [2026-05-09] Antigravity
        CHANGE  : Added session support and asset persistence logic.
        REASON  : User requested permanent storage of discovered MAC/Firmware.
        """
        # [TELEMETRY] Overlay real-time data from Go Engine (via RPC service)
        # [2026-05-10] engineer@sistem.id
        # CHANGE  : Use nas_id instead of nasname for telemetry lookup
        # REASON  : Consistency with Go SNMP poller and unified Redis schema
        raw_tel = await zabbix_rpc_service.get_nas_telemetry(nas_obj.id)
        if not raw_tel:
            # Fallback to nasname (IP) for transitional support
            raw_tel = await zabbix_rpc_service.get_nas_telemetry(nas_obj.nasname) or {}

        # 1. Start with Database Fallbacks (from DeviceStatus join)
        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen mapping in _overlay_telemetry.
        # REASON  : Supporting Solusi B (Model Status Ganda) to map new status fields to the returned Nas object.
        # IMPACT  : _overlay_telemetry NAS service, API responses
        # REF     : none
        tel_data = {
            "is_online": row["is_online"] if row["is_online"] is not None else False,
            "is_snmp_active": row["is_snmp_active"] if row["is_snmp_active"] is not None else False,
            "is_radius_active": row["is_radius_active"] if row["is_radius_active"] is not None else False,
            "last_radius_seen": row["last_radius_seen"],
            "cpu_percent": row["cpu_percent"] or 0.0,
            "memory_percent": row["memory_percent"] or 0.0,
            "storage_percent": 0.0,
            "uptime_seconds": row["uptime_seconds"] or 0,
            "active_sessions": row["active_sessions"] or 0,
            "traffic_in_bps": row["traffic_in_bps"] or 0,
            "traffic_out_bps": row["traffic_out_bps"] or 0,
            "latency_ms": row["latency_ms"] or 0.0,
            "packet_loss": row["packet_loss"] or 0.0,
            "availability_pct": row["availability_pct"] or 100.0,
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
            mapping = {
                "is_online": ("is_online", bool),
                "cpu_percent": ("cpu_percent", float),
                "cpu_temperature": ("cpu_temperature", float),
                "memory_percent": ("memory_percent", float),
                "storage_percent": ("storage_percent", float),
                "storage_size_bytes": ("storage_size_bytes", int),
                "uptime_seconds": ("uptime_seconds", int),
                "active_sessions": ("active_sessions", int),
                "active_clients": (
                    "active_sessions",
                    int,
                ),  # Support both naming conventions
                "traffic_in_bps": ("traffic_in_bps", int),
                "traffic_out_bps": ("traffic_out_bps", int),
                "latency_ms": ("latency_ms", float),
                "last_seen": ("last_seen", str),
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
                        if val is not None:
                            # [2026-05-19] engineer@sistem.id
                            # CHANGE  : Convert empty string 'last_seen' from Redis to None.
                            # REASON  : Prevents Pydantic validation error in NasRead schema when a newly created NAS has not been polled yet.
                            # IMPACT  : nas_service, backend-frontend API communication
                            # REF     : none
                            if target_key == "last_seen" and val == "":
                                tel_data[target_key] = None
                            else:
                                tel_data[target_key] = type_cast(val)
                    except ValueError, TypeError:
                        pass

        # 2.5 [REALTIME ENRICHMENT] Fetch high-fidelity data from Zabbix
        # Frequency Control:
        # - Metrics (CPU/RAM): Every 60 seconds
        # - Assets (MAC/Firmware): Every 7 days OR if missing OR if force_assets=True

        tel_data.get("last_seen")
        now = datetime.now(UTC)

        # Check if assets need update
        last_asset_sync_str = nas_obj.extra_data.get("last_asset_sync")
        last_asset_sync = (
            datetime.fromisoformat(last_asset_sync_str) if last_asset_sync_str else None
        )

        needs_assets = (
            force_assets
            or not last_asset_sync
            or (now - last_asset_sync).days >= 7
            or not nas_obj.management_mac
            or "11:22:33" in (nas_obj.management_mac or "")
        )

        # 1. Enrichment from DeviceStatus Join (Already in 'row')
        # [2026-05-11] engineer@sistem.id
        # CHANGE  : Removed redundant session.execute() on the same AsyncSession.
        # REASON  : AsyncSession is not concurrent-safe; gather() was causing IllegalStateError.
        # IMPACT  : Fixed 'Failed to synchronize infrastructure registry' error in UI.
        pass  # All data from db_status is already in tel_data from 'row' mapping.

        # 2. Fallback / Enrichment from Zabbix (Slow Path)
        # If DB data is missing, stale, or incomplete, we call Zabbix
        if (
            not tel_data.get("mac_address")
            or not tel_data.get("last_seen")
            or needs_assets
        ):
            # Trigger immediate poll if data is missing or assets are requested
            await zabbix_rpc_service.trigger_poll(nas_obj.nasname)

            # Try reading from Redis (populated by Go Engine periodic polling)
            zbx_data = await zabbix_rpc_service.get_nas_telemetry(nas_obj.id)
            if not zbx_data:
                zbx_data = await zabbix_rpc_service.get_nas_telemetry(nas_obj.nasname)

            if zbx_data:
                tel_data.update(zbx_data)

        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen cleanup for disabled devices.
        # REASON  : Ensuring consistent offline state representations when a NAS is administratively disabled.
        # IMPACT  : _overlay_telemetry NAS service, API responses
        # REF     : none
        if not nas_obj.is_enabled:
            tel_data["is_online"] = False
            tel_data["is_snmp_active"] = False
            tel_data["is_radius_active"] = False
            tel_data["last_radius_seen"] = None
            tel_data["latency_ms"] = None
            tel_data["cpu_percent"] = None
            tel_data["memory_percent"] = None
            tel_data["traffic_in_bps"] = None
            tel_data["traffic_out_bps"] = None
            tel_data["active_sessions"] = None
            tel_data.pop("interfaces", None)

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

    async def sync_all_to_redis(self, session: AsyncSession) -> dict[str, int]:
        """[POLLER SYNC] Reconcile all NAS devices to Redis DB 1.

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
                db_index=settings.REDIS_DB_GO,
            )
            # 2. State (nx to prevent wiping real-time data if already exists)
            # [2026-05-11] engineer@sistem.id
            # CHANGE  : Use set() instead of hset() to match Go Engine JSON pattern.
            # REASON  : Consistency across engines and unified cache.get() usage.
            await cache.set(
                f"telemetry:nas:{nas.id}:state",
                value={
                    "status": "offline",
                    "cpu_percent": 0.0,
                    "memory_percent": 0.0,
                    "uptime_seconds": 0,
                    "active_sessions": 0,
                    "traffic_in_bps": 0,
                    "traffic_out_bps": 0,
                },
                ttl=600,  # 10 minutes expiry matches Go Engine
                db_index=settings.REDIS_DB_GO,
            )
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

        # Initial telemetry state so Poller discovers it via Keys("telemetry:nas:*:state")
        # [2026-05-19] engineer@sistem.id
        # CHANGE  : Set initial 'last_seen' to None instead of empty string.
        # REASON  : Prevent Pydantic ValidationError on empty string datetime parsing for new NAS.
        # IMPACT  : nas_service.create, Redis initialization
        # REF     : none
        await cache.set(
            f"telemetry:nas:{nas.id}:state",
            value={
                "status": "offline",
                "last_seen": None,
                "active_sessions": 0,
                "traffic_in_bps": 0,
                "traffic_out_bps": 0,
            },
            ttl=600,
            db_index=settings.REDIS_DB_GO,
        )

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
            payload: dict[str, Any] = obj_in
        else:
            payload = obj_in.model_dump(exclude_unset=True)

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

        # [2026-05-13] Antigravity
        # CHANGE  : Conditionally initialize telemetry state key only if missing or disabled.
        # REASON  : Blindly writing {"status": "offline"} on every update/enable action instantly erased active real-time metrics polled by Go Engine, causing the dashboard charts/latency to disappear upon saving NAS settings.
        # IMPACT  : nas_service.update, redis_telemetry_state
        state_key = f"telemetry:nas:{nas.id}:state"
        existing_state = await cache.get(state_key, db_index=settings.REDIS_DB_GO)
        if not existing_state or not nas.is_enabled:
            await cache.set(
                state_key,
                value={"status": "offline"},
                ttl=600,
                db_index=settings.REDIS_DB_GO,
            )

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
                f"nas:lookup:ip:{obj.nasname}", db_index=settings.REDIS_DB_GO,
            )
            await cache.delete(
                f"telemetry:nas:{obj.id}:state",
                db_index=settings.REDIS_DB_GO,
            )
            # Also cleanup IP-based state used by Go
            await cache.delete(
                f"telemetry:nas:{obj.nasname}:state",
                db_index=settings.REDIS_DB_GO,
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
                        str(nas.snmp_auth_protocol), 1,
                    ),
                    "snmp_auth_password": field_encryption.decrypt(
                        nas.snmp_auth_password,
                    )
                    if nas.snmp_auth_password
                    else "",
                    "snmp_priv_protocol": priv_proto_map.get(
                        str(nas.snmp_priv_protocol), 1,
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
            db_index=settings.REDIS_DB_GO,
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
                "templates": ["Template Net Network Generic Device SNMP"],
            }
            if snmp_ver == "v3":
                host_spec.update(
                    {
                        "snmp_security_name": nas.snmp_security_name or "",
                        "snmp_auth_protocol": nas.snmp_auth_protocol or 1,
                        "snmp_auth_password": field_encryption.decrypt(
                            nas.snmp_auth_password,
                        )
                        if nas.snmp_auth_password
                        else "",
                        "snmp_priv_protocol": nas.snmp_priv_protocol or 1,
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
        """Fetch SNMP item mappings/OIDs from Zabbix and cache in Redis DB 2.

        [2026-05-17] engineer@sistem.id
        CHANGE  : Implemented Zabbix templates extraction and Redis schema caching for the Rust Engine.
        REASON  : SNMP polling is fully executed by the native Rust Engine which loads dynamic OIDs from Redis.
        IMPACT  : nas_service, Redis DB 2 schema cache, Rust Engine poller loop
        REF     : none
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
                    "nas.sync_zabbix_template.host_not_found", nasname=nas.nasname,
                )
                return False

            # 2. Retrieve all active items for the host
            items = await zabbix_service.client.get_items(host["hostid"])
            if not items:
                logger.warning(
                    "nas.sync_zabbix_template.no_items_found", hostid=host["hostid"],
                )
                return False

            # 3. Filter for SNMP-capable items having OIDs
            snmp_schema = []
            for item in items:
                oid = item.get("snmp_oid")
                if oid and oid.strip():
                    snmp_schema.append(
                        {
                            "itemid": item["itemid"],
                            "name": item["name"],
                            "key": item["key_"],
                            "oid": oid.strip(),
                            "units": item.get("units", ""),
                        },
                    )

            if snmp_schema:
                # [2026-05-18] engineer@sistem.id
                # CHANGE  : Write schema to both settings.REDIS_DB_RUST (DB 2) and settings.REDIS_DB_GO (DB 1).
                # REASON  : Ensures that the Rust Engine poller (which connects to the shared DB 1 runtime cache) can dynamically resolve SNMP MIB schemas.
                # IMPACT  : sync_zabbix_template_to_redis
                # REF     : none
                schema_key = f"telemetry:nas:{nas.id}:schema"
                await cache.set(
                    schema_key,
                    snmp_schema,  # cache.set automatically handles JSON serialization
                    db_index=settings.REDIS_DB_RUST,
                )
                await cache.set(
                    schema_key,
                    snmp_schema,
                    db_index=settings.REDIS_DB_GO,
                )
                logger.info(
                    "nas.sync_zabbix_template.success",
                    nas_id=nas.id,
                    items_count=len(snmp_schema),
                )
                return True

        except Exception as e:
            logger.exception(
                "nas.sync_zabbix_template.failed", nas_id=nas.id, error=str(e),
            )
        return False


nas_service = NasService(Nas)
