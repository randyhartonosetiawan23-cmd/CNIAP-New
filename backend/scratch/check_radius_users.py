import asyncio
from sqlmodel import select, desc
from app.db.session import AsyncSessionLocal

# Import all models to ensure mapper is initialized correctly
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.session_model import AdminSession
from app.domains.topology.models.topology import Site, Room, Rack
from app.domains.radius.models.radius_models import (
    RadCheck, RadReply, RadiusUserMetadata, 
    RadiusProfile, RadiusProfileAttribute, 
    RadUserGroup, RadGroupCheck, RadGroupReply,
    RadAcct, RadPostAuth, Nas
)
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile

async def check_radius_users():
    async with AsyncSessionLocal() as session:
        # Get all unique usernames from radcheck
        stmt_check = select(RadCheck.username).distinct()
        result_check = await session.execute(stmt_check)
        usernames = result_check.scalars().all()
        
        print(f"Auditing {len(usernames)} RADIUS users...\n")
        print(f"{'Username':<20} {'Status':<10} {'Deleted':<8} {'Last Auth':<20} {'Result':<10}")
        print("-" * 75)
        
        for username in usernames:
            # Check metadata
            stmt_meta = select(RadiusUserMetadata).where(RadiusUserMetadata.username == username)
            result_meta = await session.execute(stmt_meta)
            meta = result_meta.scalar_one_or_none()
            
            status = "Active" if (not meta or meta.is_active) else "Inactive"
            deleted = "No" if (not meta or not meta.is_deleted) else "Yes"
            
            # Check last auth attempt
            stmt_auth = select(RadPostAuth).where(RadPostAuth.username == username).order_by(desc(RadPostAuth.authdate)).limit(1)
            result_auth = await session.execute(stmt_auth)
            last_auth = result_auth.scalar_one_or_none()
            
            auth_time = str(last_auth.authdate.strftime("%Y-%m-%d %H:%M")) if last_auth else "Never"
            auth_result = last_auth.reply if last_auth else "N/A"
            
            print(f"{username:<20} {status:<10} {deleted:<8} {auth_time:<20} {auth_result:<10}")

if __name__ == "__main__":
    asyncio.run(check_radius_users())
