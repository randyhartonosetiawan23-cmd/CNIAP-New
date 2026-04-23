import asyncio

from app.db.session import engine
from sqlalchemy import text


async def check_columns() -> None:
    async with engine.begin() as conn:
        res = await conn.execute(
            text(
                "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'coa_audit'",
            ),
        )
        for _r in res.fetchall():
            pass


if __name__ == "__main__":
    asyncio.run(check_columns())
