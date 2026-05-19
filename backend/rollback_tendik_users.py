# [2026-05-19] engineer@sistem.id
# CHANGE  : Created rollback script to revert Tendik bulk assignment back to None.
# REASON  : Requirement of Rule 2: Critical Change Protocol (Rollback Mitigation Plan).
# IMPACT  : RADIUS User groups.
# REF     : none

import asyncio
import sys
from pathlib import Path

# Add backend root to path
sys.path.append(str(Path(__file__).resolve().parent))

import structlog
from sqlmodel import select

from app.db.session import async_session_factory
from app.domains.topology.models.topology import Site, Room, Rack  # noqa: F401
from app.domains.radius.models.radius_models import RadUserGroup
from app.core.cache import cache

logger = structlog.get_logger("maintenance.rollback_tendik")

async def rollback():
    logger.info("maintenance.rollback_tendik.start")
    
    async with async_session_factory() as session:
        # Find all groups with the specific comment
        stmt = select(RadUserGroup).where(RadUserGroup.comment == "Updated to Tendik via bulk maintenance script")
        res = await session.execute(stmt)
        groups = res.scalars().all()
        
        logger.info("maintenance.rollback_candidates_found", count=len(groups))
        
        for g in groups:
            username = g.username
            g.groupname = "None"
            g.comment = "Reverted back to None via rollback script"
            session.add(g)
            
            # Evict cache
            try:
                await cache.delete(f"radius:user:{username}")
            except Exception:
                pass
                
        if groups:
            await session.commit()
            logger.info("maintenance.rollback_commit_success")
        else:
            logger.info("maintenance.rollback_no_changes")

if __name__ == "__main__":
    asyncio.run(rollback())
