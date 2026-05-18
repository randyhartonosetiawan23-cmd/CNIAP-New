import asyncio
from app.db.session import async_session_maker
from app.domains.radius.services.radius_service import radius_service

async def main():
    async with async_session_maker() as session:
        users = await radius_service.get_users_details_bulk(session, usernames=['ujicoba'])
        for u in users:
            print(u.model_dump_json())

asyncio.run(main())
