import asyncio
from app.db.session import get_session
from app.domains.radius.router import read_radius_users
from app.domains.topology.models import Site

async def main():
    async for session in get_session():
        response = await read_radius_users(session=session)
        with open("scratch/output.txt", "w") as f:
            f.write(f"STATUS: {response.status_code}\n")
            f.write(f"BODY: {response.body.decode('utf-8')}\n")

asyncio.run(main())
