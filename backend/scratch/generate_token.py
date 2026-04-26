import asyncio
import uuid
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from app.db.session import AsyncSessionLocal
from app.domains.identity.models.user_model import AdminUser
from app.security.manager import create_access_token
from app.domains.identity.services.session_service import session_service

async def get_token():
    async with AsyncSessionLocal() as session:
        stmt = select(AdminUser).where(AdminUser.username == "admin_core")
        result = await session.execute(stmt)
        user = result.scalars().first()
        if not user:
            print("User not found")
            return

        # Create a session
        admin_session = await session_service.create_session(
            session,
            user=user,
            ip_address="127.0.0.1",
            user_agent="CLI-Test"
        )
        
        token = create_access_token(
            subject=str(user.public_id),
            extra_claims={
                "ver": user.token_version,
                "jti": admin_session.token_id
            }
        )
        print(token)

if __name__ == "__main__":
    asyncio.run(get_token())
