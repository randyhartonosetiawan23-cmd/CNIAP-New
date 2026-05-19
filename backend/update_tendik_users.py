# [2026-05-19] engineer@sistem.id
# CHANGE  : Created one-off maintenance script to bulk assign users with no groups (or group 'none') to 'Tendik' and activate their accounts.
# REASON  : User forgot to assign groups and activate accounts during a bulk import of 400+ users.
# IMPACT  : RADIUS User groups, activation states, and Redis cache.
# REF     : none

import asyncio
import sys
from pathlib import Path

# Add backend root to path
sys.path.append(str(Path(__file__).resolve().parent))

import structlog
from sqlmodel import select, delete

from app.db.session import async_session_factory
# Pre-import topology models to resolve mapper relationship references (SQLAlchemy)
from app.domains.topology.models.topology import Site, Room, Rack  # noqa: F401
from app.domains.radius.models.radius_models import RadCheck, RadUserGroup, RadiusUserMetadata
from app.core.cache import cache

logger = structlog.get_logger("maintenance.update_tendik")

async def update_users(dry_run: bool = True):
    logger.info("maintenance.update_tendik.start", dry_run=dry_run)
    
    async with async_session_factory() as session:
        # 1. Fetch all users from RadCheck (distinct usernames)
        stmt_users = select(RadCheck.username).distinct()
        res_users = await session.execute(stmt_users)
        all_usernames = res_users.scalars().all()
        
        logger.info("maintenance.fetch_all_users", total_radcheck_users=len(all_usernames))
        
        updated_count = 0
        skipped_count = 0
        
        for username in all_usernames:
            # 2. Check current group mapping
            stmt_group = select(RadUserGroup).where(RadUserGroup.username == username)
            res_group = await session.execute(stmt_group)
            groups = res_group.scalars().all()
            
            needs_update = False
            existing_group_record = None
            
            if not groups:
                # No group assigned at all -> Needs Tendik
                needs_update = True
            else:
                # Group exists, check if any of them is empty or "none"
                for g in groups:
                    if g.groupname.strip().lower() in ("none", "", "null"):
                        needs_update = True
                        existing_group_record = g
                        break
            
            if needs_update:
                logger.info("maintenance.user_candidate_found", username=username, current_groups=[g.groupname for g in groups])
                
                if not dry_run:
                    # A. Handle group assignment
                    if existing_group_record:
                        # Update existing group name to Tendik
                        existing_group_record.groupname = "Tendik"
                        existing_group_record.comment = "Updated to Tendik via bulk maintenance script"
                        session.add(existing_group_record)
                    else:
                        # Create new group assignment
                        new_group = RadUserGroup(
                            username=username,
                            groupname="Tendik",
                            priority=1,
                            comment="Assigned Tendik via bulk maintenance script",
                        )
                        session.add(new_group)
                    
                    # B. Ensure account is active in RadiusUserMetadata
                    stmt_meta = select(RadiusUserMetadata).where(RadiusUserMetadata.username == username)
                    res_meta = await session.execute(stmt_meta)
                    db_meta = res_meta.scalar_one_or_none()
                    
                    if db_meta:
                        db_meta.is_active = True
                        session.add(db_meta)
                    else:
                        new_meta = RadiusUserMetadata(
                            username=username,
                            is_active=True,
                        )
                        session.add(new_meta)
                    
                    # C. Evict cache
                    try:
                        await cache.delete(f"radius:user:{username}")
                    except Exception as ce:
                        logger.warning("maintenance.cache_eviction_warning", username=username, error=str(ce))
                
                updated_count += 1
            else:
                skipped_count += 1
        
        if not dry_run and updated_count > 0:
            await session.commit()
            logger.info("maintenance.commit_success", updated_total=updated_count)
        else:
            logger.info("maintenance.dry_run_complete_or_no_changes", updated_candidate_count=updated_count, skipped_count=skipped_count)
            
    return updated_count, skipped_count

if __name__ == "__main__":
    dry_run = True
    if len(sys.argv) > 1 and sys.argv[1].lower() == "execute":
        dry_run = False
        
    try:
        asyncio.run(update_users(dry_run=dry_run))
    except Exception as e:
        logger.exception("maintenance.execution_failed", error=str(e))
        sys.exit(1)
