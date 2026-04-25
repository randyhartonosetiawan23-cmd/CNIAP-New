"""
═══════════════════════════════════════════════════════════════════════════════
CNIAP - WebSocket API Endpoints
═══════════════════════════════════════════════════════════════════════════════

WebSocket endpoints for real-time communication:
- /ws/{user_id} - Main connection endpoint
- Room subscriptions via query params
- JWT authentication

@module api/v1/ws
@author CNIAP Team
"""

import asyncio
from typing import Annotated, Any

import structlog
from fastapi import APIRouter, Depends, Query, WebSocket, WebSocketDisconnect, status

from app.api import deps
from app.core.websocket import ws_manager

logger = structlog.get_logger()

router = APIRouter()


async def get_current_user_ws(
    websocket: WebSocket,
    token: Annotated[str | None, Query(None)] = None,
) -> str | None:
    """
    Authenticate WebSocket connection via JWT token.
    Token can be passed as query param: ws://host/ws?token=xxx
    """
    from app.security.manager import TokenError, decode_token

    if not token:
        logger.warning("websocket.auth_missing_token")
        return None

    try:
        payload = decode_token(token)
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
    rooms: str = Query("global", description="Comma-separated room names"),
) -> None:
    """
    Main WebSocket endpoint for real-time events.

    Authentication:
        Pass JWT token as query param: ?token=<jwt>

    Rooms:
        Subscribe to rooms: ?rooms=dashboard,alerts,monitoring
        Available rooms: global, dashboard, alerts, monitoring, topology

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
    # Authenticate
    user_id = await get_current_user_ws(websocket, token)
    if not user_id:
        logger.warning("websocket.unauthorized_attempt", rooms=rooms)
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # Parse rooms
    room_list = [r.strip() for r in rooms.split(",") if r.strip()]

    # Connect
    await ws_manager.connect(websocket, user_id, room_list)

    try:
        # Send welcome message
        await websocket.send_json(
            {
                "event": "connected",
                "data": {
                    "user_id": user_id,
                    "rooms": room_list,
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
                    # Subscribe to additional room
                    room = data.get("room")
                    if room:
                        ws_manager._rooms[room].add(user_id)
                        ws_manager._connection_metadata[websocket]["rooms"].append(room)
                        await websocket.send_json(
                            {
                                "event": "subscribed",
                                "data": {"room": room},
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
