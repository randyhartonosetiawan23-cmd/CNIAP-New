from typing import TYPE_CHECKING

from sqlalchemy import delete
from structlog import get_logger

from app.domains.radius.models.radius_models import (
    RadGroupCheck,
    RadGroupReply,
    RadiusProfile,
    RadiusProfileAttribute,
)
from app.domains.radius.schemas.radius_common import RadiusAttributeKind
from app.domains.radius.services.radius_qos_service import qos_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.radius.schemas.radius_profile import (
        RadiusProfileCreate,
        RadiusProfileUpdate,
    )

logger = get_logger("service.radius.profile")


class RadiusProfileService:
    """[NMS ABSTRACTION] Service to manage Radius Profiles (Groups).
    Syncs high-level NMS structure to low-level FreeRADIUS tables (radgroupcheck, radgroupreply).
    """

    async def _sync_profile_to_radius(
        self,
        session: AsyncSession,
        profile: RadiusProfile,
        old_name: str | None = None,
    ) -> None:
        """Sync RadiusProfile -> RadGroupCheck / RadGroupReply.
        Including converting BandwidthProfile to attributes.
        """
        logger.info("radius.profile.sync.start", profile=profile.name)

        # 1. Clear existing group attributes
        # Use old_name if rename occurred, otherwise use current profile name
        cleanup_name = old_name or profile.name
        await session.execute(
            delete(RadGroupReply).where(RadGroupReply.groupname == cleanup_name),
        )
        await session.execute(
            delete(RadGroupCheck).where(RadGroupCheck.groupname == cleanup_name),
        )

        # 2. Sync Custom Attributes
        for attr in profile.attributes:
            if attr.is_check:
                db_check = RadGroupCheck(
                    groupname=profile.name,
                    attribute=attr.attribute,
                    op=attr.op,
                    value=attr.value,
                    comment=attr.comment or "Synced by NMS",
                )
                session.add(db_check)
            else:
                db_reply = RadGroupReply(
                    groupname=profile.name,
                    attribute=attr.attribute,
                    op=attr.op,
                    value=attr.value,
                    comment=attr.comment or "Synced by NMS",
                )
                session.add(db_reply)

        # 3. Sync QoS Bandwidth Profile (if exists)
        if profile.bandwidth_profile_id:
            logger.info(
                "radius.profile.sync.qos",
                profile=profile.name,
                bandwidth_id=profile.bandwidth_profile_id,
            )
            qos_attrs = await qos_service.resolve_bandwidth_profile(
                session,
                profile.bandwidth_profile_id,
            )

            for attr_name, op, val in qos_attrs:
                # Insert all QoS attributes.
                # The NAS will ignore what it doesn't understand (Policy Brain approach).

                db_reply_qos = RadGroupReply(
                    groupname=profile.name,
                    attribute=attr_name,
                    op=op,
                    value=val,
                    comment=f"QoS Profile #{profile.bandwidth_profile_id}",
                )
                session.add(db_reply_qos)

        # 4. Sync Access Control (Device Limits & Schedule)
        # 4a. Simultaneous-Use (Check Attribute)
        if profile.simultaneous_use:
            sess_limit = RadGroupCheck(
                groupname=profile.name,
                attribute="Simultaneous-Use",
                op=":=",
                value=str(profile.simultaneous_use),
                comment="NMS Device Limit",
            )
            session.add(sess_limit)

        # 4b. Session-Timeout (Reply Attribute)
        if profile.session_timeout:
            timeout_limit = RadGroupReply(
                groupname=profile.name,
                attribute="Session-Timeout",
                op="=",
                value=str(profile.session_timeout),
                comment="NMS Session Timeout",
            )
            session.add(timeout_limit)

        # 4c. Schedule / Login-Time (Check Attribute)
        if (
            profile.schedule_days
            and profile.schedule_start_time
            and profile.schedule_end_time
        ):
            # Convert ["Mon", "Tue"] -> "MoTu"
            day_map = {
                "Mon": "Mo",
                "Tue": "Tu",
                "Wed": "We",
                "Thu": "Th",
                "Fri": "Fr",
                "Sat": "Sa",
                "Sun": "Su",
            }
            days_str = "".join([day_map.get(d, "") for d in profile.schedule_days])
            time_str = (
                f"{profile.schedule_start_time.replace(':', '')}-"
                f"{profile.schedule_end_time.replace(':', '')}"
            )
            val = f"{days_str}{time_str}"  # e.g., Wk0800-1700 or MoTuWe0800-1700

            time_limit = RadGroupCheck(
                groupname=profile.name,
                attribute="Login-Time",
                op=":=",
                value=val,
                comment="NMS Schedule",
            )
            session.add(time_limit)

        # 4d. MikroTik Extensions (Reply Attributes)
        if profile.mikrotik_address_list:
            addr_list = RadGroupReply(
                groupname=profile.name,
                attribute="Mikrotik-Address-List",
                op="=",
                value=profile.mikrotik_address_list,
                comment="NMS MikroTik Address List",
            )
            session.add(addr_list)

        if profile.mikrotik_group:
            mt_group = RadGroupReply(
                groupname=profile.name,
                attribute="Mikrotik-Group",
                op="=",
                value=profile.mikrotik_group,
                comment="NMS MikroTik User Group",
            )
            session.add(mt_group)

        logger.info("radius.profile.sync.success", profile=profile.name)

    async def create_profile(
        self,
        session: AsyncSession,
        payload: RadiusProfileCreate,
        created_by: str,
    ) -> RadiusProfile:
        """Create NMS Profile and sync to RADIUS."""
        db_obj = RadiusProfile(
            name=payload.name,
            description=payload.description,
            tracking_mode=payload.tracking_mode,
            bandwidth_profile_id=payload.bandwidth_profile_id,
            simultaneous_use=payload.simultaneous_use,
            session_timeout=payload.session_timeout,
            schedule_days=payload.schedule_days,
            schedule_start_time=payload.schedule_start_time,
            schedule_end_time=payload.schedule_end_time,
            mikrotik_address_list=payload.mikrotik_address_list,
            mikrotik_group=payload.mikrotik_group,
            created_by=created_by,
        )
        session.add(db_obj)

        # Add attributes
        for attr in payload.attributes:
            db_attr = RadiusProfileAttribute(
                attribute=attr.attribute,
                op=attr.op,
                value=attr.value,
                is_check=(attr.kind == RadiusAttributeKind.CHECK),
                comment="Initial Setup",
            )
            # Link via back_populates or append to 'attributes'
            db_obj.attributes.append(db_attr)

        # Commit first to get ID and ensure constraints
        await session.commit()
        await session.refresh(db_obj)

        # Sync to RADIUS tables
        await self._sync_profile_to_radius(session, db_obj)
        await session.commit()

        return db_obj

    async def update_profile(
        self,
        session: AsyncSession,
        profile_id: int,
        payload: RadiusProfileUpdate,
        updated_by: str,
    ) -> RadiusProfile | None:
        """Update NMS Profile and re-sync."""
        db_obj = await session.get(RadiusProfile, profile_id)
        if not db_obj:
            return None

        old_name = db_obj.name

        # Update basic fields
        if payload.name:
            db_obj.name = payload.name
        if payload.description is not None:
            db_obj.description = payload.description
        if payload.tracking_mode:
            db_obj.tracking_mode = payload.tracking_mode
        if payload.is_active is not None:
            db_obj.is_active = payload.is_active
        if payload.bandwidth_profile_id is not None:
            # allow clearing by passing 0 or handle None differently?
            # In Pydantic update, None usually means no change, but here Int | None field...
            # We assume if payload.bandwidth_profile_id is passed, it updates.
            db_obj.bandwidth_profile_id = payload.bandwidth_profile_id

        # Update Access Control Fields
        if payload.simultaneous_use is not None:
            db_obj.simultaneous_use = payload.simultaneous_use
        if payload.session_timeout is not None:
            db_obj.session_timeout = payload.session_timeout
        if payload.schedule_days is not None:
            db_obj.schedule_days = payload.schedule_days
        if payload.schedule_start_time is not None:
            db_obj.schedule_start_time = payload.schedule_start_time
        if payload.schedule_end_time is not None:
            db_obj.schedule_end_time = payload.schedule_end_time
        if payload.mikrotik_address_list is not None:
            db_obj.mikrotik_address_list = payload.mikrotik_address_list
        if payload.mikrotik_group is not None:
            db_obj.mikrotik_group = payload.mikrotik_group

        # Update attributes if provided (Full replacement for simplicity)
        if payload.attributes is not None:
            # Clear old NMS logic attributes
            # (Note: Cascade delete takes care of DB, but we need to remove from session if loaded)
            # Actually easier to just clear the list
            db_obj.attributes.clear()

            for attr in payload.attributes:
                db_attr = RadiusProfileAttribute(
                    attribute=attr.attribute,
                    op=attr.op,
                    value=attr.value,
                    is_check=(attr.kind == RadiusAttributeKind.CHECK),
                )
                db_obj.attributes.append(db_attr)

        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)

        # If name changed, we need to migrate users? Or radgroup tables use name as key.
        # This implementation assumes we sync internal ID, but FreeRADIUS uses 'groupname'.
        # If we change 'name', we must update 'radusergroup' and 'radgroup*' tables.
        if old_name != db_obj.name:
            # Need to update references in radusergroup
            # update radusergroup set groupname = new where groupname = old
            from sqlalchemy import update

            from app.domains.radius.models.radius_models import RadUserGroup

            await session.execute(
                update(RadUserGroup)
                .where(RadUserGroup.groupname == old_name)
                .values(groupname=db_obj.name),
            )

        # Re-Sync
        await self._sync_profile_to_radius(session, db_obj, old_name=old_name)
        await session.commit()

        # [PROPAGATION] Trigger CoA for active sessions if critical attributes changed
        # We trigger if: 1. Bandwidth changed, 2. Profile disabled (force disconnect)
        if payload.bandwidth_profile_id is not None or payload.is_active is False:
            from app.domains.radius.services.radius_coa_service import (
                radius_coa_service,
            )

            max_down = None
            max_up = None

            if db_obj.bandwidth_profile_id:
                # Resolve current bandwidth limits
                qos_attrs = await qos_service.resolve_bandwidth_profile(
                    session,
                    db_obj.bandwidth_profile_id,
                )
                # For MikroTik: "max_up/max_down"
                for attr_name, _op, val in qos_attrs:
                    if attr_name == "Mikrotik-Rate-Limit":
                        try:
                            up, down = val.split("/")
                            # Remove 'k' or 'M' suffixes if present (assuming k for now)
                            max_up = int(up.rstrip('kM'))
                            max_down = int(down.rstrip('kM'))
                        except Exception:
                            logger.warning(
                                "radius.profile.coa.parse_failed",
                                val=val,
                                note="Failed to parse MikroTik-Rate-Limit for CoA",
                            )

            await radius_coa_service.propagate_profile_change(
                session=session,
                profile_name=db_obj.name,
                max_down_kbps=max_down,
                max_up_kbps=max_up,
                force_disconnect=(db_obj.is_active is False),
            )

        return db_obj

    async def delete_profile(
        self,
        session: AsyncSession,
        profile_id: int,
    ) -> bool:
        """Delete NMS Profile and clean up FreeRADIUS tables.
        [ATOMIC] Ensures no orphaned group records remain in radgroup*.
        """
        db_obj = await session.get(RadiusProfile, profile_id)
        if not db_obj:
            return False

        profile_name = db_obj.name

        logger.info("radius.profile.delete.start", profile=profile_name, id=profile_id)

        # 1. Delete from FreeRADIUS tables
        # Use profile_name to identify records
        await session.execute(
            delete(RadGroupReply).where(RadGroupReply.groupname == profile_name),
        )
        await session.execute(
            delete(RadGroupCheck).where(RadGroupCheck.groupname == profile_name),
        )

        # 2. Delete from NMS table (Cascades to radius_profile_attributes)
        await session.delete(db_obj)
        await session.commit()

        # 3. Propagate force disconnect to active sessions
        from app.domains.radius.services.radius_coa_service import radius_coa_service
        await radius_coa_service.propagate_profile_change(
            session=session,
            profile_name=profile_name,
            force_disconnect=True,
        )

        logger.info("radius.profile.delete.success", profile=profile_name)
        return True


profile_service = RadiusProfileService()
