import asyncio

from app.db.session import engine
from sqlalchemy import text


async def main():
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT nasname, community, aliases FROM nas LIMIT 5"))
        rows = res.fetchall()
        for row in rows:
            print(f"NAS: {row.nasname}, Community: {row.community}, Aliases: {row.aliases}")

if __name__ == "__main__":
    asyncio.run(main())
