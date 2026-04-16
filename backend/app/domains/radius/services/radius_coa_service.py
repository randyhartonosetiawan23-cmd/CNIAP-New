import uuid

from typing import TYPE_CHECKING, Any, ClassVar

from pydantic import SecretStr
from structlog import get_logger

from app.core.rabbitmq import rabbitmq_publisher

if TYPE_CHECKING:
    import asyncio

logger = get_logger("service.radius_coa")


class RadiusCoAService:
    """
    [MODERNIZED] Radius CoA Service (Python Brain -> Go Execution).

    Architecture:
    1. Python validates usage/logic.
    2. Python determines specific Vendor Attributes (MikroTik v6 vs v7, UniFi, etc).
    3. Python constructs a 'Raw Attribute' payload.
    4. Python publishes to RabbitMQ 'go.coa.requests'.
    5. Go Engine (Dumb) sends the actual UDP packet.
    """

    async def send_coa_request_async(
        self,
        nas_ip: str,
        secret: SecretStr,
        task_id: str,
        vendor_strategy: str = "generic",
        attributes: list[dict[str, Any]] | None = None,
    ) -> bool:
        """
        Send a generic CoA request via RabbitMQ.

        Args:
            vendor_strategy: 'mikrotik', 'unifi', 'cisco', 'generic'
            attributes: List of RawAttribute dicts:
                        {'id': 8, 'value': '192.168.1.1', 'data_type': 'ip'}
                        {'id': 26, 'vendor_id': 14988, 'vendor_type': 8, 'value': '10M/10M', 'data_type': 'string'}
        """
        payload = {
            "task_id": task_id,
            "nas_ip": nas_ip,
            "secret": secret.get_secret_value(),
            "attributes": attributes or [],
        }

        # Routing key for Go handler
        routing_key = "go.coa.requests"

        logger.info(
            "radius.coa.publish",
            nas_ip=nas_ip,
            strategy=vendor_strategy,
            count=len(attributes or []),
        )

        try:
            # We use the generic publisher. Ensure RabbitMQ is connected.
            await rabbitmq_publisher.publish(
                message=payload,
                routing_key=routing_key,
                exchange_name="campus.events",  # Standard exchange
            )
            return True
        except Exception as e:
            logger.exception("radius.coa.publish_failed", error=str(e))
            return False

    async def change_bandwidth(
        self,
        nas_ip: str,
        secret: SecretStr,
        username: str,
        max_down_kbps: int,
        max_up_kbps: int,
        vendor: str = "mikrotik",  # mikrotik, unifi, etc
    ) -> bool:
        """
        High-Level API to change bandwidth.
        IMPLEMENTS THE "HARDCODED" LOGIC requested by User for stability.
        """
        pass

        task_id = str(uuid.uuid4())

        raw_attrs = []

        # 1. Always identify User
        raw_attrs.append(
            {"id": 1, "value": username, "data_type": "string"},  # User-Name
        )

        # 2. Add Vendor Specifics (The "Hardcoded" Logic)

        # MIKROTIK (Works for v6 & v7)
        if vendor.lower() in ["mikrotik", "mikrotik_v6", "mikrotik_v7"]:
            # Mikrotik-Rate-Limit (Vendor 14988, Type 8)
            # Format: Rx/Tx (upload/download from router perspective? usually client-up/client-down in NMS logic)
            # NMS max_up_kbps = Client Upload = Router Rx
            # NMS max_down_kbps = Client Download = Router Tx
            # MikroTik format: rx-rate[/tx-rate]
            # So: upload/download (k=kbps, M=Mbps)

            # Using integer bits is safer if converted to k/M strings
            val_str = f"{max_up_kbps}k/{max_down_kbps}k"

            raw_attrs.append(
                {
                    "id": 26,  # VSA
                    "vendor_id": 14988,
                    "vendor_type": 8,  # Mikrotik-Rate-Limit
                    "value": val_str,
                    "data_type": "string",
                },
            )

        # UNIFI / WISPr (Standard)
        elif vendor.lower() in ["unifi", "ruckus", "wispr"]:
            # WISPr-Bandwidth-Max-Down (Vendor 14122, Type 2, Integer bps)
            raw_attrs.append(
                {
                    "id": 26,
                    "vendor_id": 14122,
                    "vendor_type": 2,
                    "value": str(max_down_kbps * 1024),
                    "data_type": "integer",
                },
            )
            # WISPr-Bandwidth-Max-Up (Vendor 14122, Type 3, Integer bps)
            raw_attrs.append(
                {
                    "id": 26,
                    "vendor_id": 14122,
                    "vendor_type": 3,
                    "value": str(max_up_kbps * 1024),
                    "data_type": "integer",
                },
            )

        # CISCO (Legacy/AV-Pair)
        elif vendor.lower() == "cisco":
            # Ascend-Data-Rate (Vendor 529, Type 197, Int) - Just an example
            # Really depends on model (IOS vs WLC).
            # Let's use standard Ascend/Lucent attributes often supported
            logger.warning(
                "coa.bandwidth.cisco_not_implemented",
                vendor=vendor,
                note="Cisco bandwidth CoA attributes vary by model (IOS/WLC). "
                "Implement Ascend-Data-Rate or Cisco-AVPair as needed.",
            )

        return await self.send_coa_request_async(
            nas_ip,
            secret,
            task_id,
            vendor,
            raw_attrs,
        )

    # Keep strong references to background tasks to prevent GC
    _background_tasks: ClassVar[set[asyncio.Task[Any]]] = set()

    def send_disconnect_request(
        self,
        nas_ip: str,
        secret: SecretStr,
        username: str | None = None,
        session_id: str | None = None,
    ) -> bool:
        """
        Send Disconnect-Request (PoD) to NAS via Go Engine.

        This is a synchronous wrapper that publishes a disconnect request
        to RabbitMQ for the Go Engine to handle.

        Args:
            nas_ip: NAS IP address to send CoA to
            secret: RADIUS shared secret
            username: Target username to disconnect
            session_id: Target session ID to disconnect

        Returns:
            True if the message was published successfully
        """
        import asyncio
        pass

        task_id = str(uuid.uuid4())

        # Build disconnect attributes
        raw_attrs = []

        # RFC 5176: Disconnect-Request must identify the session
        if username:
            raw_attrs.append(
                {"id": 1, "value": username, "data_type": "string"},  # User-Name
            )
        if session_id:
            raw_attrs.append(
                {
                    "id": 44,
                    "value": session_id,
                    "data_type": "string",
                },  # Acct-Session-Id
            )

        payload = {
            "task_id": task_id,
            "nas_ip": nas_ip,
            "secret": secret.get_secret_value(),
            "packet_type": "disconnect",  # Signal Go Engine this is a PoD
            "attributes": raw_attrs,
        }

        routing_key = "go.coa.requests"

        logger.info(
            "radius.disconnect.publish",
            nas_ip=nas_ip,
            username=username,
            session_id=session_id,
        )

        try:
            # Run async publish in sync context
            # Use local reference to avoid unbound local error in some edge cases
            current_loop: asyncio.AbstractEventLoop | None = None
            try:
                current_loop = asyncio.get_running_loop()
            except RuntimeError:
                pass  # No running loop

            if current_loop and current_loop.is_running():
                # Already in async context, create task
                task = asyncio.create_task(
                    rabbitmq_publisher.publish(
                        message=payload,
                        routing_key=routing_key,
                        exchange_name="campus.events",
                    ),
                )
                # Add to set to prevent GC
                self._background_tasks.add(task)
                task.add_done_callback(self._background_tasks.discard)
                return True
            # Sync context, run until complete
            # Create a new loop if none exists (rare in FastAPI but possible in scripts)
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            loop.run_until_complete(
                rabbitmq_publisher.publish(
                    message=payload,
                    routing_key=routing_key,
                    exchange_name="campus.events",
                ),
            )
            return True
        except Exception as e:
            logger.exception("radius.disconnect.publish_failed", error=str(e))
            return False

    async def disconnect_user(self, session: Any, username: str) -> int:
        """
        Disconnect all active sessions for a user.
        Finds active sessions in RadAcct, resolves NAS secret, and sends disconnects.

        [PERF] Also invalidates session cache for consistency.
        """
        from sqlmodel import select

        from app.domains.radius.models import Nas, RadAcct
        from app.domains.radius.services.session_cache import radius_session_cache

        # Find active sessions
        stmt = select(RadAcct).where(
            RadAcct.username == username,
            RadAcct.acctstoptime.is_(None),
        )
        res = await session.execute(stmt)
        active_sessions = res.scalars().all()

        count = 0
        for acct in active_sessions:
            if not acct.nasipaddress:
                continue

            # Fetch NAS secret
            nas_stmt = select(Nas).where(Nas.nasname == acct.nasipaddress)
            nas_res = await session.execute(nas_stmt)
            nas = nas_res.scalars().first()

            if nas and nas.secret:
                # Call generic disconnect (which handles asyncio wrapping if needed,
                # but we are already async here, so we might need to be careful if it creates loop)
                # send_disconnect_request is sync wrapper.
                # If we are in async context, calling send_disconnect_request calls loop.run_until_complete which fails if loop running.
                # BUT send_disconnect_request handles `loop.is_running()` check! (Line 217).
                # So it is safe to call.

                self.send_disconnect_request(
                    nas_ip=acct.nasipaddress,
                    secret=SecretStr(nas.secret),
                    username=username,
                    session_id=acct.acctsessionid,
                )
                count += 1

                # [PERF] Invalidate individual session from cache
                if acct.acctuniqueid:
                    await radius_session_cache.invalidate_session(acct.acctuniqueid)
            else:
                logger.warning("disconnect_user.no_nas", ip=acct.nasipaddress)

        # [PERF] Invalidate user's active sessions cache
        if count > 0:
            await radius_session_cache.invalidate_user_sessions(username)
            logger.info(
                "disconnect_user.cache_invalidated",
                username=username,
                sessions_disconnected=count,
            )

        return count


radius_coa_service = RadiusCoAService()
