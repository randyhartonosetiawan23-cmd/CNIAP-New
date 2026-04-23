import asyncio

from app.db.session import engine
from sqlalchemy import text


async def list_tables() -> None:
    async with engine.begin() as conn:
        res = await conn.execute(
            text(
                "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public'",
            ),
        )
        tables = [r[0] for r in res.fetchall()]
        for _t in sorted(tables):
            pass


if __name__ == "__main__":
    asyncio.run(list_tables())
