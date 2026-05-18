import asyncio
from app.db.session import get_session
from app.domains.radius.services.radius_service import radius_service
from app.domains.topology.models import Site  # to fix the relationship error

async def main():
    async for session in get_session():
        users = await radius_service.get_users_details_bulk(session, usernames=['ujicoba'])
        for u in users:
            print(u.model_dump_json())

asyncio.run(main())
