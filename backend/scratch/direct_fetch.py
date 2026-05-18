import asyncio
from sqlalchemy import select, distinct
from app.db.session import SessionLocal
from app.domains.radius.models import RadCheck
from app.domains.radius.services.radius_service import radius_service

async def main():
    async with SessionLocal() as session:
        stmt = select(distinct(RadCheck.username)).offset(0).limit(100)
        result = await session.execute(stmt)
        usernames = result.scalars().all()
        print(f"Usernames: {usernames}")
        
        users = await radius_service.get_users_details_bulk(session, usernames=usernames)
        print(f"Users: {[u.model_dump() for u in users]}")

asyncio.run(main())
