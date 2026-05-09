import asyncio
from sqlmodel import select
from app.db.session import AsyncSessionLocal
from app.domains.identity.models.user_model import AdminUser
from app.core.datetime_utils import utcnow

async def check_users():
    async with AsyncSessionLocal() as session:
        stmt = select(AdminUser)
        result = await session.execute(stmt)
        users = result.scalars().all()
        
        now = utcnow()
        
        print(f"{'ID':<4} {'Username':<15} {'Active':<7} {'Deleted':<8} {'Fail':<4} {'LockedUntil':<25} {'Expired':<7}")
        print("-" * 80)
        for user in users:
            locked_until_str = str(user.locked_until) if user.locked_until else "None"
            is_locked = user.locked_until > now if user.locked_until else False
            
            # Check password rotation
            # (Simplified check: assuming settings.PASSWORD_ROTATION_DAYS is 90 if not loaded)
            is_expired = user.must_rotate_password or user.require_password_change
            
            print(f"{user.id:<4} {user.username:<15} {str(user.is_active):<7} {str(user.is_deleted):<8} {user.failed_login_count:<4} {locked_until_str:<25} {str(is_expired):<7}")

if __name__ == "__main__":
    asyncio.run(check_users())
