"""═══════════════════════════════════════════════════════════════════════════════
CNIAP - WebSocket Event Broadcasting Manager
═══════════════════════════════════════════════════════════════════════════════

Real-time event broadcasting system with:
- Connection registry per user/room
- Event type routing (session, alert, metric, audit)
- Redis pub/sub for multi-instance support
- Heartbeat and reconnection handling

@module core/websocket
@author CNIAP Team
"""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any

import structlog
from pydantic import BaseModel

if TYPE_CHECKING:
    from fastapi import WebSocket

logger = structlog.get_logger()

# ═══════════════════════════════════════════════════════════════════════════════
# EVENT TYPES
# ═══════════════════════════════════════════════════════════════════════════════


class EventType(StrEnum):
    """Supported WebSocket event types."""

    # Session events
    SESSION_START = "session.start"
    SESSION_END = "session.end"
    SESSION_UPDATE = "session.update"

    # Alert events
    ALERT_NEW = "alert.new"
    ALERT_RESOLVED = "alert.resolved"

    # Metric events
    METRIC_UPDATE = "metric.update"
    TRAFFIC_UPDATE = "traffic.update"

    # System events
    SYSTEM_NOTIFICATION = "system.notification"

    # Zabbix events
    ZABBIX_PROBLEM = "zabbix.problem"
    ZABBIX_RESOLVED = "zabbix.resolved"
    HOST_STATUS_CHANGE = "host.status_change"

    # NAS Outage events [2026-07-03] OpenCode
    # CHANGE  : Added NAS Outage lifecycle events.
    # REASON  : Real-time broadcast of outage open/resolve/update and service status.
    # REF     : Phase 1 — NAS Outage Audit & SLA
    NAS_OUTAGE_OPENED = "nas.outage.opened"
    NAS_OUTAGE_RESOLVED = "nas.outage.resolved"
    NAS_OUTAGE_UPDATED = "nas.outage.updated"
    SERVICE_STATUS_CHANGE = "service.status_changed"


class WebSocketMessage(BaseModel):
    """Standard WebSocket message format."""

    event: str
    data: dict[str, Any]
    timestamp: str = ""

    def __init__(self, **data: Any) -> None:
        if not data.get("timestamp"):
            data["timestamp"] = datetime.now(UTC).isoformat()
        super().__init__(**data)


# ═══════════════════════════════════════════════════════════════════════════════
# CONNECTION MANAGER
# ═══════════════════════════════════════════════════════════════════════════════


class ConnectionManager:
    """Manages WebSocket connections with room-based broadcasting."""

    def __init__(self) -> None:
        self._user_connections: dict[str, list[WebSocket]] = defaultdict(list)
        self._rooms: dict[str, set[str]] = defaultdict(set)
        self._active_connections: list[WebSocket] = []
        self._connection_metadata: dict[WebSocket, dict[str, Any]] = {}

    async def connect(
        self, websocket: WebSocket, user_id: str, rooms: list[str] | None = None
    ) -> None:
        await websocket.accept()
        self._active_connections.append(websocket)
        self._user_connections[user_id].append(websocket)
        self._connection_metadata[websocket] = {
            "user_id": user_id,
            "connected_at": datetime.now(UTC).isoformat(),
            "rooms": rooms or ["global"],
        }
        for room in rooms or ["global"]:
            self._rooms[room].add(user_id)
        logger.info(
            "websocket.connected",
            user_id=user_id,
            rooms=rooms or ["global"],
            total_connections=len(self._active_connections),
        )

    def disconnect(self, websocket: WebSocket, user_id: str) -> None:
        if websocket in self._active_connections:
            self._active_connections.remove(websocket)
        if websocket in self._user_connections[user_id]:
            self._user_connections[user_id].remove(websocket)
        metadata = self._connection_metadata.pop(websocket, {})
        for room in metadata.get("rooms", []):
            self._rooms[room].discard(user_id)
        logger.info(
            "websocket.disconnected",
            user_id=user_id,
            total_connections=len(self._active_connections),
        )

    async def broadcast(self, message: WebSocketMessage) -> int:
        sent = 0
        dead_connections: list[WebSocket] = []
        for connection in list(self._active_connections):
            try:
                await connection.send_json(message.model_dump())
                sent += 1
            except Exception:
                dead_connections.append(connection)
        for conn in dead_connections:
            meta = self._connection_metadata.get(conn, {})
            self.disconnect(conn, meta.get("user_id", "unknown"))
        return sent

    async def broadcast_to_room(self, room: str, message: WebSocketMessage) -> int:
        sent = 0
        user_ids = tuple(self._rooms.get(room, set()))
        for user_id in user_ids:
            sent += await self.send_to_user(user_id, message)
        return sent

    async def send_to_user(self, user_id: str, message: WebSocketMessage) -> int:
        sent = 0
        connections = list(self._user_connections.get(user_id, []))
        dead_connections: list[WebSocket] = []
        for connection in connections:
            try:
                await connection.send_json(message.model_dump())
                sent += 1
            except Exception:
                dead_connections.append(connection)
        for conn in dead_connections:
            self.disconnect(conn, user_id)
        return sent

    @property
    def connection_count(self) -> int:
        return len(self._active_connections)

    @property
    def user_count(self) -> int:
        return len([u for u, conns in self._user_connections.items() if conns])

    def get_room_users(self, room: str) -> set[str]:
        return set(self._rooms.get(room, set()))


# GLOBAL INSTANCE
ws_manager = ConnectionManager()

# HELPER FUNCTIONS


async def broadcast_event(
    event_type: EventType | str,
    data: dict[str, Any],
    room: str | None = None,
    user_id: str | None = None,
) -> int:
    """Convenience function to broadcast events.
    Args:
        event_type: Type of event from EventType enum
        data: Event payload
        room: Optional room to broadcast to
        user_id: Optional specific user to send to
    Returns:
        Number of successful sends
    """
    message = WebSocketMessage(
        event=event_type if isinstance(event_type, str) else event_type.value,
        data=data,
    )
    if user_id:
        return await ws_manager.send_to_user(user_id, message)
    if room:
        return await ws_manager.broadcast_to_room(room, message)
    return await ws_manager.broadcast(message)


async def notify_session_event(
    session_id: str,
    username: str,
    action: str,
    nas_ip: str | None = None,
    full_name: str | None = None,
) -> None:
    event_map = {
        "start": EventType.SESSION_START,
        "end": EventType.SESSION_END,
        "update": EventType.SESSION_UPDATE,
    }
    event_type = event_map.get(action, EventType.SESSION_UPDATE)
    await broadcast_event(
        event_type,
        {
            "session_id": session_id,
            "username": username,
            "full_name": full_name,
            "action": action,
            "nas_ip": nas_ip,
        },
        room="dashboard",
    )


async def notify_alert(
    alert_id: str, severity: str, title: str, message: str, resolved: bool = False
) -> None:
    event_type = EventType.ALERT_RESOLVED if resolved else EventType.ALERT_NEW
    await broadcast_event(
        event_type,
        {
            "alert_id": alert_id,
            "severity": severity,
            "title": title,
            "message": message,
        },
        room="alerts",
    )


async def notify_zabbix_problem(
    problem_id: str, host: str, trigger: str, severity: int, resolved: bool = False
) -> None:
    event_type = EventType.ZABBIX_RESOLVED if resolved else EventType.ZABBIX_PROBLEM
    await broadcast_event(
        event_type,
        {
            "problem_id": problem_id,
            "host": host,
            "trigger": trigger,
            "severity": severity,
        },
        room="monitoring",
    )


# [2026-07-03] OpenCode
# CHANGE  : Added NAS Outage notification helper.
# REASON  : Real-time broadcast of outage lifecycle events.
# REF     : Phase 1 — NAS Outage Audit & SLA
async def notify_nas_outage(
    event_type: EventType,
    nas_id: int,
    nasname: str,
    outage_id: int,
    severity: str,
    status: str,
    estimated_cause: str | None = None,
) -> None:
    """Broadcast NAS outage lifecycle events."""
    await broadcast_event(
        event_type,
        {
            "nas_id": nas_id,
            "nasname": nasname,
            "outage_id": outage_id,
            "severity": severity,
            "status": status,
            "estimated_cause": estimated_cause,
        },
        room="monitoring",
    )


async def notify_service_status(
    service_id: int, service_name: str, overall_status: str
) -> None:
    """Broadcast service status changes."""
    await broadcast_event(
        EventType.SERVICE_STATUS_CHANGE,
        {
            "service_id": service_id,
            "service_name": service_name,
            "overall_status": overall_status,
        },
        room="monitoring",
    )
