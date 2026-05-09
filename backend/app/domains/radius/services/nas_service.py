import asyncio
import secrets
import string
from ipaddress import AddressValueError, ip_address
from typing import TYPE_CHECKING, Any

from sqlalchemy import func, or_, text
from sqlalchemy.exc import SQLAlchemyError as SAError
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.core.config import settings
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.observability.services.zabbix_service import zabbix_service
from app.domains.radius.models import Nas
from app.domains.radius.schemas.nas import NasCreate, NasUpdate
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
        stmt = (
            select(
                Nas,
                DeviceStatus.is_online,
                DeviceStatus.cpu_percent,
                DeviceStatus.memory_percent,
                DeviceStatus.uptime_seconds,
                DeviceStatus.active_clients.label("active_sessions"),
                DeviceStatus.traffic_in_bps,
                DeviceStatus.traffic_out_bps,
                DeviceStatus.latency_ms,
                DeviceStatus.packet_loss,
                DeviceStatus.availability_pct,
                DeviceStatus.updated_at.label("last_seen"),
                DeviceStatus.mac_address,
            )
            .outerjoin(DeviceStatus, Nas.id == DeviceStatus.nas_id)
            .where(Nas.id == id)
        )
        result = await session.execute(stmt)
        row = result.mappings().first()

        if not row:
            return None

        nas_obj = row["Nas"]
        nas_obj.__dict__["is_online"] = (
            row["is_online"] if row["is_online"] is not None else False
        )
        nas_obj.__dict__["cpu_percent"] = row["cpu_percent"]
        nas_obj.__dict__["memory_percent"] = row["memory_percent"]
        nas_obj.__dict__["uptime_seconds"] = row["uptime_seconds"]
        nas_obj.__dict__["active_sessions"] = row["active_sessions"]
        nas_obj.__dict__["traffic_in_bps"] = row["traffic_in_bps"]
        nas_obj.__dict__["traffic_out_bps"] = row["traffic_out_bps"]
        nas_obj.__dict__["latency_ms"] = row["latency_ms"]
        nas_obj.__dict__["packet_loss"] = row["packet_loss"]
        nas_obj.__dict__["availability_pct"] = row["availability_pct"]
        nas_obj.__dict__["last_seen"] = row["last_seen"]
        nas_obj.__dict__["mac_address"] = row["mac_address"]

        # [TELEMETRY] Overlay real-time Redis data for high-frequency NOC monitoring (DB 1)
        tel_key = f"telemetry:nas:{nas_obj.id}:state"
        raw_tel = await cache.hgetall(tel_key, db_index=settings.REDIS_DB_GO)

        if raw_tel:
            nas_obj.__dict__.update(
                {
                    "is_online": raw_tel.get("status") == "online",
                    "cpu_percent": float(raw_tel.get("cpu_pct", 0))
                    if raw_tel.get("cpu_pct")
                    else nas_obj.__dict__.get("cpu_percent", 0),
                    "memory_percent": float(raw_tel.get("mem_pct", 0))
                    if raw_tel.get("mem_pct")
                    else nas_obj.__dict__.get("memory_percent", 0),
                    "uptime_seconds": int(raw_tel.get("uptime", 0))
                    if raw_tel.get("uptime")
                    else nas_obj.__dict__.get("uptime_seconds", 0),
                    "active_sessions": int(raw_tel.get("sessions", 0))
                    if raw_tel.get("sessions")
                    else nas_obj.__dict__.get("active_sessions", 0),
                    "traffic_in_bps": int(raw_tel.get("in_bps", 0))
                    if raw_tel.get("in_bps")
                    else nas_obj.__dict__.get("traffic_in_bps", 0),
                    "traffic_out_bps": int(raw_tel.get("out_bps", 0))
                    if raw_tel.get("out_bps")
                    else nas_obj.__dict__.get("traffic_out_bps", 0),
                    "latency_ms": float(raw_tel.get("latency", 0))
                    if raw_tel.get("latency")
                    else nas_obj.__dict__.get("latency_ms", 0.0),
                    "packet_loss": float(raw_tel.get("loss", 0))
                    if raw_tel.get("loss")
                    else nas_obj.__dict__.get("packet_loss", 0.0),
                    "availability_pct": float(raw_tel.get("availability", 100))
                    if raw_tel.get("availability")
                    else nas_obj.__dict__.get("availability_pct", 100.0),
                    "last_seen": raw_tel.get("last_seen")
                    or nas_obj.__dict__.get("last_seen"),
                    "mac_address": raw_tel.get("mac")
                    or nas_obj.__dict__.get("mac_address"),
                }
            )

        return nas_obj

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

    async def get_multi_with_total(
        self,
        session: AsyncSession,
        *,
        skip: int = 0,
        limit: int = 100,
        filter_soft_deleted: bool = True,
    ) -> tuple[list[Any], int]:
        """Fetch multiple NAS with telemetry from high-performance Redis cache or DB."""

        # [PERF] First check for a full list cache to avoid DB heavy lifting
        cache_key_list = "nas:inventory:list:default"
        use_list_cache = skip == 0 and limit == 100 and filter_soft_deleted

        if use_list_cache:
            try:
                cached_data = await cache.get(cache_key_list)
                if cached_data:
                    logger.debug("nas.service.get_multi.list_cache_hit")
                    items = []
                    for item in cached_data["items"]:
                        try:
                            # Use model_validate safely
                            items.append(Nas.model_validate(item))
                        except Exception:
                            logger.warning("nas.service.get_multi.cache_validation_failed", item_id=item.get('id'))
                            continue
                    
                    if items:
                        for i, item in enumerate(items):
                            if i < len(cached_data.get("telemetry", [])):
                                item.__dict__.update(cached_data["telemetry"][i])
                        return items, cached_data["total"]
            except Exception as e:
                logger.warning("nas.service.get_multi.cache_read_failed", error=str(e))

        # 1. Base query for NAS inventory
        stmt = select(Nas).where(Nas.is_deleted.is_(False)).order_by(Nas.nasname)

        # 2. Total Count
        count_stmt = select(func.count(Nas.id)).where(Nas.is_deleted.is_(False))
        total_result = await session.execute(count_stmt)
        total = total_result.scalar_one()

        # 3. Paginated Items
        stmt = stmt.offset(skip).limit(limit)
        result = await session.execute(stmt)
        nas_items = result.scalars().all()

        # [ENTERPRISE] Real-time Telemetry Overlay from Redis Hashes
        # [PERF] Use asyncio.gather for parallel fetching
        enriched_items = []
        telemetry_snap = []

        async def fetch_telemetry(nas: Nas) -> dict[str, Any]:
            tel_key = f"telemetry:nas:{nas.id}:state"
            try:
                raw_tel = await cache.hgetall(tel_key, db_index=settings.REDIS_DB_GO)
                if not raw_tel:
                    return {}
                
                return {
                    "is_online": raw_tel.get("status") == "online",
                    "cpu_percent": float(raw_tel.get("cpu_pct", 0)) if raw_tel.get("cpu_pct") else 0.0,
                    "memory_percent": float(raw_tel.get("mem_pct", 0)) if raw_tel.get("mem_pct") else 0.0,
                    "uptime_seconds": int(raw_tel.get("uptime", 0)) if raw_tel.get("uptime") else 0,
                    "active_sessions": int(raw_tel.get("sessions", 0)) if raw_tel.get("sessions") else 0,
                    "traffic_in_bps": int(raw_tel.get("in_bps", 0)) if raw_tel.get("in_bps") else 0,
                    "traffic_out_bps": int(raw_tel.get("out_bps", 0)) if raw_tel.get("out_bps") else 0,
                    "latency_ms": float(raw_tel.get("latency", 0)) if raw_tel.get("latency") else 0.0,
                    "packet_loss": float(raw_tel.get("loss", 0)) if raw_tel.get("loss") else 0.0,
                    "availability_pct": float(raw_tel.get("availability", 100)) if raw_tel.get("availability") else 100.0,
                    "last_seen": raw_tel.get("last_seen") if raw_tel.get("last_seen") else None,
                    "mac_address": raw_tel.get("mac"),
                }
            except Exception as e:
                logger.warning("nas.service.get_multi.telemetry_fetch_failed", nas_id=nas.id, error=str(e))
                return {}

        tel_results = await asyncio.gather(*[fetch_telemetry(nas) for nas in nas_items])

        for nas, tel in zip(nas_items, tel_results):
            # Default fallback telemetry
            default_tel = {
                "is_online": False,
                "cpu_percent": 0.0,
                "memory_percent": 0.0,
                "uptime_seconds": 0,
                "active_sessions": 0,
                "traffic_in_bps": 0,
                "traffic_out_bps": 0,
                "latency_ms": 0.0,
                "packet_loss": 0.0,
                "availability_pct": 100.0,
                "last_seen": None,
                "mac_address": None,
            }
            
            # Update with actual telemetry if available
            if tel:
                default_tel.update(tel)
            
            nas.__dict__.update(default_tel)
            enriched_items.append(nas)
            telemetry_snap.append(default_tel)

        if use_list_cache:
            try:
                await cache.set(
                    cache_key_list,
                    {
                        "items": [item.model_dump() for item in enriched_items],
                        "telemetry": telemetry_snap,
                        "total": total,
                    },
                    ttl=5,
                )
            except Exception as e:
                logger.warning("nas.service.get_multi.cache_write_failed", error=str(e))

        return enriched_items, total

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

        # [REDIS SYNC] Sync secret to Redis for Go Engine (DB 1)
        if nas.secret:
            secret_value = (
                nas.secret.get_secret_value()
                if hasattr(nas.secret, "get_secret_value")
                else str(nas.secret)
            )
            await cache.set(
                f"nas:secret:{nas.nasname}",
                secret_value,
                ttl=None,
                db_index=settings.REDIS_DB_GO,
            )

        # [TELEMETRY] Seed Redis for Go Engine SNMP Poller (DB 1)
        # Metadata for polling (IP and Community)
        await cache.hset(
            f"nas:meta:{nas.id}",
            mapping={
                "ip": nas.nasname,
                "community": nas.community or "public",
            },
            db_index=settings.REDIS_DB_GO,
        )
        # Initial telemetry state so Poller discovers it via Keys("telemetry:nas:*:state")
        await cache.hset(
            f"telemetry:nas:{nas.id}:state",
            mapping={
                "status": "offline",
                "last_seen": "",
            },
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
                obj_in=obj_in,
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

        # [REDIS SYNC] Update secret in Redis if changed or renamed (Go Engine DB)
        if secret_rotated or nas.nasname != nasname_before:
            if nasname_before != nas.nasname:
                await cache.delete(
                    f"nas:secret:{nasname_before}",
                    db_index=settings.REDIS_DB_GO,
                )
            if nas.secret:
                secret_value = (
                    nas.secret.get_secret_value()
                    if hasattr(nas.secret, "get_secret_value")
                    else str(nas.secret)
                )
                await cache.set(
                    f"nas:secret:{nas.nasname}",
                    secret_value,
                    ttl=None,
                    db_index=settings.REDIS_DB_GO,
                )

        # [TELEMETRY] Update Redis metadata for Go Engine SNMP Poller
        if cache.redis:
            await cache.redis.hset(
                f"nas:meta:{nas.id}",
                mapping={
                    "ip": nas.nasname,
                    "community": nas.community or "public",
                },
            )
            # Ensure the telemetry state key exists so it gets polled
            await cache.redis.hsetnx(
                f"telemetry:nas:{nas.id}:state", "status", "offline"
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
                await zabbix_service.delete_host_if_exists(obj)

            # [REDIS SYNC] Cleanup secret from Redis (Go Engine DB)
            await cache.delete(
                f"nas:secret:{obj.nasname}", db_index=settings.REDIS_DB_GO
            )

            # [PERF] Invalidate inventory list cache
            await cache.delete("nas:inventory:list:default")

            # [POLLER SYNC] Cleanup metadata (DB 1)
            await cache.delete(f"nas:meta:{obj.id}", db_index=settings.REDIS_DB_GO)
            await cache.delete(
                f"telemetry:nas:{obj.id}:state", db_index=settings.REDIS_DB_GO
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
                    + AnalyticsHourlyUsage.total_download
                ).label("total_bytes"),
            )
            .where(
                AnalyticsHourlyUsage.nas_ip
                == (select(Nas.nasname).where(Nas.id == nas_id).scalar_subquery())
            )
            .where(AnalyticsHourlyUsage.bucket >= cutoff)
            .group_by(AnalyticsHourlyUsage.bucket)
            .order_by(AnalyticsHourlyUsage.bucket.asc())
        )

        try:
            infra_res = await session.execute(
                infra_query, {"nas_id": nas_id, "cutoff": cutoff}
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


nas_service = NasService(Nas)
