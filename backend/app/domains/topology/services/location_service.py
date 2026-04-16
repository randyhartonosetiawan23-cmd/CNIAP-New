"""
Location Service
Core Logic for Mobility Tracking & Roaming Analysis.
"""

from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.domains.radius.models import Nas, RadiusProfile, RadUserGroup, TrackingMode
from app.domains.topology.models.location_model import (
    UserCurrentLocation,
    UserLocationHistory,
)
from app.domains.topology.models.topology import Rack, Room, Site

if TYPE_CHECKING:
    from sqlmodel import Session


def utcnow() -> datetime:
    return datetime.now(UTC)


def get_user_tracking_mode(session: Session, username: str) -> TrackingMode:
    """
    Resolve User Tracking Mode via Group Profile.
    Default: COARSE.
    """
    # 1. Cari Group user dari radusergroup (Priority Highest)
    statement = (
        select(RadiusProfile)
        .join(RadUserGroup, RadiusProfile.name == RadUserGroup.groupname)
        .where(RadUserGroup.username == username)
        .order_by(RadUserGroup.priority)  # Priority 1 = Top, ascending default
        .limit(1)
    )
    profile = session.exec(statement).first()  # type: ignore[call-overload]

    if profile:
        return profile.tracking_mode

    return TrackingMode.COARSE


def resolve_ap_location(
    session: Session,
    ap_name: str,
) -> tuple[Nas | None, Room | None, Site | None]:
    """
    Cari detail lokasi berdasarkan identitas AP (NAS-IP-Address atau NAS-Identifier).
    Logic fallback: Nas.room -> Nas.rack.room -> Nas.site.
    """
    # Cari NAS
    # Mypy issue with joinedload and Select: https://github.com/sqlalchemy/sqlalchemy/issues/8853
    statement = (
        select(Nas)
        .options(
            joinedload(Nas.room).joinedload(Room.site),  # type: ignore[arg-type]
            joinedload(Nas.rack).joinedload(Rack.room).joinedload(Room.site),  # type: ignore[arg-type]
            joinedload(Nas.site),  # type: ignore[arg-type]
        )
        .where((Nas.nasname == ap_name) | (Nas.shortname == ap_name))  # type: ignore[arg-type]
    )
    nas = session.exec(statement).first()  # type: ignore[call-overload]

    if not nas:
        return None, None, None

    # Logic Fallback Room
    room = None
    site = None

    # 1. Direct Room Mapping (Ceiling AP)
    if nas.room:
        room = nas.room
        site = nas.room.site

    # 2. Rack Mapping (Wall Plate / Rack AP)
    elif nas.rack and nas.rack.room:
        room = nas.rack.room
        site = nas.rack.room.site

    # 3. Direct Site Mapping (Outdoor AP / Hall)
    elif nas.site:
        site = nas.site

    return nas, room, site


def process_location_update(
    session: Session,
    username: str,
    mac_address: str,
    ap_name: str,
    ip_address: str,
    session_id: str,
    rssi: int | None = None,
) -> None:
    """
    Main Logic: Receive Accounting Packet -> Update Location.
    """

    # 1. Cek Tracking Mode
    mode = get_user_tracking_mode(session, username)
    if mode == TrackingMode.OFF:
        return

    # 2. Resolve Location
    _nas, room, site = resolve_ap_location(session, ap_name)

    site_id = site.id if site else None
    site_code = site.code if site else None
    room_id = room.id if room else None
    room_name = room.name if room else None

    # 3. Get Current State (Hot Storage)
    current_loc = session.get(UserCurrentLocation, username)

    # Flag logging
    should_log_history = False
    event_type = "ROAMING"

    prev_site_code = None
    prev_ap_name = None

    if current_loc:
        prev_site_code = current_loc.site_code
        prev_ap_name = current_loc.ap_name

        # Detect Changes
        is_site_changed = site_code != prev_site_code
        is_ap_changed = ap_name != prev_ap_name

        # Logic Mode
        if mode == TrackingMode.COARSE:
            if is_site_changed:
                should_log_history = True
                event_type = "BUILDING_CHANGE"

        elif mode == TrackingMode.FULL and (is_ap_changed or is_site_changed):
            should_log_history = True
            event_type = "ROAMING" if not is_site_changed else "BUILDING_CHANGE"

        # Update Existing
        current_loc.mac_address = mac_address
        current_loc.ap_name = ap_name
        current_loc.site_id = site_id
        current_loc.room_id = room_id
        current_loc.site_code = site_code
        current_loc.room_name = room_name
        current_loc.last_seen = utcnow()
        current_loc.session_id = session_id
        current_loc.ip_address = ip_address

    else:
        # New Session / First Time Seen
        should_log_history = (
            True  # Log first appearance? Or depends on policy. Let's log 'NEW_SESSION'
        )
        event_type = "NEW_SESSION"

        current_loc = UserCurrentLocation(
            username=username,
            mac_address=mac_address,
            ap_name=ap_name,
            site_id=site_id,
            room_id=room_id,
            site_code=site_code,
            room_name=room_name,
            last_seen=utcnow(),
            session_id=session_id,
            ip_address=ip_address,
        )
        session.add(current_loc)

    # 4. Insert History (Cold Storage)
    if should_log_history:
        history = UserLocationHistory(
            username=username,
            mac_address=mac_address,
            timestamp=utcnow(),
            event_type=event_type,
            prev_site=prev_site_code,
            curr_site=site_code,
            prev_ap=prev_ap_name,
            curr_ap=ap_name,
            rssi=rssi,
        )
        session.add(history)

    session.commit()
