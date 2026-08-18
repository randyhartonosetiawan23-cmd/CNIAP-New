# [2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Added WebSocket room authorization with permission-based access control.
# REASON  : Any authenticated user could subscribe to any room without permission checks.
# IMPACT  : WebSocket security — backend/app/api/v1/endpoints/ws.py
# REF     : Phase 1 — WebSocket Security

"""CNIAP - WebSocket API Endpoints

WebSocket endpoints for real-time communication:
- /ws/{user_id} - Main connection endpoint
- Room subscriptions via query params
- JWT authentication
- Room authorization (NEW: permission-based)

@module api/v1/ws
@author CNIAP Team
"""

import asyncio
import secrets
from typing import Annotated, Any

import structlog
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel

from app.api import deps
from app.core.config import settings
from app.core.websocket import ws_manager

logger = structlog.get_logger()

router = APIRouter()


# ═══════════════════════════════════════════════════════════════════════════════
# ROOM AUTHORIZATION
# ═══════════════════════════════════════════════════════════════════════════════

# Room → required permission mapping.
# Only users with the listed permission can subscribe to the room.
# Rooms not in this map are open to all authenticated users.
ROOM_PERMISSIONS: dict[str, str] = {
    "dashboard": "system:read",
    "alerts": "monitoring:read",
    "monitoring": "monitoring:read",
    "topology": "topology:read",
}

# Default rooms for every authenticated connection (no permission check needed)
DEFAULT_ROOMS = {"global"}

# ═══════════════════════════════════════════════════════════════════════════════
# WEBSOCKET TICKET AUTH
# ═══════════════════════════════════════════════════════════════════════════════

WS_TICKET_TTL_SECONDS = 10  # Ticket valid for 10 seconds
WS_TICKET_PREFIX = "ws_ticket:"


class WsTicketResponse(BaseModel):
    """Response for WebSocket ticket request."""
    ticket: str
    expires_in: int


@router.post(
    "/ws/ticket",
    response_model=WsTicketResponse,
    summary="Request WebSocket Auth Ticket",
    dependencies=[Depends(deps.get_current_user)],
)
async def request_ws_ticket(
    current_user: deps.CurrentUserDep,
) -> WsTicketResponse:
    """Generate a short-lived, one-time-use WebSocket authentication ticket.

    The ticket replaces JWT-in-URL for WebSocket auth.
    Client requests a ticket via REST, then passes it as ?ticket=<token>
    when connecting to the WebSocket endpoint.

    Security:
    - Ticket is a random 32-byte hex string (not a JWT)
    - Stored in Redis with TTL (10 seconds)
    - One-time use: deleted after WebSocket connects
    - No user data embedded in the ticket itself
    """
    from app.core.cache import cache

    ticket = secrets.token_hex(32)
    cache_key = f"{WS_TICKET_PREFIX}{ticket}"

    # Store username in Redis with TTL
    await cache.set(cache_key, current_user.username, ttl=WS_TICKET_TTL_SECONDS)

    logger.info(
        "ws.ticket.issued",
        user_id=current_user.id,
        username=current_user.username,
    )

    return WsTicketResponse(
        ticket=ticket,
        expires_in=WS_TICKET_TTL_SECONDS,
    )


async def _validate_ws_ticket(ticket: str) -> str | None:
    """Validate a WebSocket ticket and return the username.

    Returns None if ticket is invalid or expired.
    Deletes the ticket from Redis (one-time use).
    """
    from app.core.cache import cache

    cache_key = f"{WS_TICKET_PREFIX}{ticket}"
    username = await cache.get(cache_key)

    if username is None:
        return None

    # Delete ticket (one-time use)
    await cache.delete(cache_key)

    return username


async def _get_user_permissions(user_id: str) -> set[str]:
    """Fetch user permissions from database for room authorization.

    Returns the set of permission strings the user has, or empty set on failure.
    """
    try:
        from sqlalchemy import select

        from app.db.session import AsyncSessionLocal
        from app.domains.identity.models.user_model import AdminUser

        async with AsyncSessionLocal() as session:
            result = await session.execute(
                select(AdminUser).where(AdminUser.username == user_id),
            )
            user = result.scalars().first()
            if user is None:
                logger.warning("ws_auth.user_not_found", user_id=user_id)
                return set()

            # Get permissions from role
            if hasattr(user, "role_obj") and user.role_obj is not None:
                return set(user.role_obj.permissions)

            # Fallback: check admin_role for super_admin (has all permissions)
            from app.domains.identity.models.role_model import AdminRole
            if hasattr(user, "admin_role") and user.admin_role == AdminRole.SUPER_ADMIN:
                return {"*"}  # Super admin has all permissions

            return set()
    except Exception as e:
        logger.exception("ws_auth.permission_fetch_error", user_id=user_id, error=str(e))
        return set()


def _has_room_permission(user_permissions: set[str], room: str) -> bool:
    """Check if user has permission to access a room.

    Rules:
    - If room has no permission requirement → allowed
    - If user has '*' (super admin) → allowed
    - If user has the required permission → allowed
    - Otherwise → denied
    """
    required = ROOM_PERMISSIONS.get(room)
    if required is None:
        return True  # No permission required
    if "*" in user_permissions:
        return True  # Super admin
    return required in user_permissions


def _filter_rooms(rooms: list[str], user_permissions: set[str]) -> tuple[list[str], list[str]]:
    """Filter rooms by user permissions.

    Returns:
        (allowed_rooms, denied_rooms)
    """
    allowed = []
    denied = []
    for room in rooms:
        if _has_room_permission(user_permissions, room):
            allowed.append(room)
        else:
            denied.append(room)
    return allowed, denied


# ═══════════════════════════════════════════════════════════════════════════════
# WEBSOCKET ENDPOINT
# ═══════════════════════════════════════════════════════════════════════════════


async def get_current_user_ws(
    websocket: WebSocket,
    token: Annotated[str | None, Query(None)] = None,
) -> str | None:
    """Authenticate WebSocket connection via JWT token.
    Token can be passed as query param: ws://host/ws?token=xxx
    """
    from app.security.manager import TokenError, decode_token

    if not token:
        logger.warning("websocket.auth_missing_token")
        return None

    try:
        payload = decode_token(token, verify_type="access")
        user_id: str | None = payload.get("sub")
        if user_id is None:
            logger.warning("websocket.auth_invalid_payload", payload=payload)
            return None
        return user_id
    except TokenError as e:
        logger.warning("websocket.auth_token_error", error=str(e))
        return None
    except Exception as e:
        logger.exception("websocket.auth_unexpected_error", error=str(e))
        return None


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: str | None = Query(None),
    ticket: str | None = Query(None),
    rooms: str = Query("global", description="Comma-separated room names"),
) -> None:
    """Main WebSocket endpoint for real-time events.

    Authentication (preferred):
        1. Request ticket via POST /api/v1/ws/ticket
        2. Pass ticket as query param: ?ticket=<hex>

    Authentication (legacy, deprecated):
        Pass JWT token as query param: ?token=<jwt>

    Rooms:
        Subscribe to rooms: ?rooms=dashboard,alerts,monitoring
        Available rooms: global, dashboard, alerts, monitoring, topology

    Room Authorization:
        Some rooms require specific permissions:
        - dashboard → system:read
        - alerts → monitoring:read
        - monitoring → monitoring:read
        - topology → topology:read
        - global → no permission required (all authenticated users)

    Message Format (incoming):
        {"type": "ping"} - Heartbeat
        {"type": "subscribe", "room": "alerts"} - Join room
        {"type": "unsubscribe", "room": "alerts"} - Leave room

    Message Format (outgoing):
        {
            "event": "session.start",
            "data": {...},
            "timestamp": "2026-01-01T00:00:00Z"
        }
    """
    # Authenticate: prefer ticket over JWT
    user_id = None
    if ticket:
        user_id = await _validate_ws_ticket(ticket)
        if user_id:
            logger.info("websocket.ticket_auth", user_id=user_id)
        else:
            logger.warning("websocket.invalid_ticket")
    # ============================================================
    # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Gate JWT query authentication behind an explicit disabled-by-default rollback flag.
    # REASON      : URL query tokens leak through proxy logs, browser history, and diagnostics.
    # RISK        : Legacy clients without ticket support are rejected with policy violation.
    # MITIGATION  : Issue one-time tickets; temporary rollback uses WS_ALLOW_LEGACY_QUERY_TOKEN=true.
    # TESTING     : Regression test covers rejection and existing tests cover explicit rollback mode.
    # APPROVAL    : Pending repository review.
    # REF         : CNIAP-0155
    # ============================================================
    if user_id is None and token and settings.WS_ALLOW_LEGACY_QUERY_TOKEN:
        user_id = await get_current_user_ws(websocket, token)
    elif user_id is None and token:
        logger.warning("websocket.legacy_query_token_rejected")
    if user_id is None:
        logger.warning("websocket.unauthorized_attempt", rooms=rooms)
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # Fetch user permissions for room authorization
    user_permissions = await _get_user_permissions(user_id)

    # Parse and filter rooms by permission
    requested_rooms = [r.strip() for r in rooms.split(",") if r.strip()]
    allowed_rooms, denied_rooms = _filter_rooms(requested_rooms, user_permissions)

    if denied_rooms:
        logger.warning(
            "websocket.rooms_denied",
            user_id=user_id,
            denied=denied_rooms,
            allowed=allowed_rooms,
        )

    # Ensure at least 'global' is in the allowed list
    if not allowed_rooms:
        allowed_rooms = ["global"]

    # Connect with only allowed rooms
    await ws_manager.connect(websocket, user_id, allowed_rooms)

    try:
        # Send welcome message (includes only authorized rooms)
        await websocket.send_json(
            {
                "event": "connected",
                "data": {
                    "user_id": user_id,
                    "rooms": allowed_rooms,
                    "denied_rooms": denied_rooms,
                    "connection_count": ws_manager.connection_count,
                },
                "timestamp": "",
            },
        )

        # Message loop
        while True:
            try:
                data = await asyncio.wait_for(
                    websocket.receive_json(),
                    timeout=60.0,  # 1 minute timeout for ping
                )

                msg_type = data.get("type", "")

                if msg_type == "ping":
                    # Respond with pong
                    await websocket.send_json({"type": "pong"})

                elif msg_type == "subscribe":
                    # Subscribe to additional room (with permission check)
                    room = data.get("room")
                    if room:
                        if _has_room_permission(user_permissions, room):
                            ws_manager._rooms[room].add(user_id)
                            ws_manager._connection_metadata[websocket]["rooms"].append(room)
                            await websocket.send_json(
                                {
                                    "event": "subscribed",
                                    "data": {"room": room},
                                },
                            )
                        else:
                            logger.warning(
                                "websocket.room_subscribe_denied",
                                user_id=user_id,
                                room=room,
                            )
                            await websocket.send_json(
                                {
                                    "event": "error",
                                    "data": {
                                        "code": "ROOM_ACCESS_DENIED",
                                        "room": room,
                                        "message": f"Insufficient permissions for room '{room}'",
                                    },
                                },
                            )

                elif msg_type == "unsubscribe":
                    # Unsubscribe from room
                    room = data.get("room")
                    if room:
                        ws_manager._rooms[room].discard(user_id)
                        await websocket.send_json(
                            {
                                "event": "unsubscribed",
                                "data": {"room": room},
                            },
                        )

            except TimeoutError:
                # Send ping to check connection
                try:
                    await websocket.send_json({"type": "ping"})
                except Exception:
                    break

    except WebSocketDisconnect:
        logger.info("websocket.client_disconnected", user_id=user_id)
    except Exception as e:
        logger.exception("websocket.error", user_id=user_id, error=str(e))
    finally:
        ws_manager.disconnect(websocket, user_id)


@router.get(
    "/ws/stats",
    dependencies=[Depends(deps.get_current_user)],
)
async def websocket_stats() -> dict[str, Any]:
    """Get WebSocket connection statistics.

    [SECURITY] Requires authentication — prevents anonymous enumeration of
    connected users and room membership.
    """
    return {
        "total_connections": ws_manager.connection_count,
        "unique_users": ws_manager.user_count,
        "rooms": {room: len(users) for room, users in ws_manager._rooms.items()},
    }
