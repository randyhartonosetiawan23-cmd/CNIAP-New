import asyncio
from sqlalchemy import select, distinct
from app.db.session import get_session
from app.domains.radius.models import RadCheck
from app.domains.radius.services.radius_service import radius_service

async def main():
    async for session in get_session():
        stmt = select(distinct(RadCheck.username)).offset(0).limit(100)
        result = await session.execute(stmt)
        usernames = result.scalars().all()
        print(f"DISTINCT USERNAMES: {usernames}")

asyncio.run(main())
