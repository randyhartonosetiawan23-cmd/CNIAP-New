import asyncio
from app.db.session import get_session
from app.domains.radius.router import read_radius_users

async def main():
    async for session in get_session():
        response = await read_radius_users(session=session)
        print("RESPONSE STATUS:", response.status_code)
        print("RESPONSE BODY:", response.body.decode('utf-8'))

asyncio.run(main())
