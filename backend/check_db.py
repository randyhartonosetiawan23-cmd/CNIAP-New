import asyncio
from typing import Any

from app.db.session import engine
from sqlalchemy import inspect


async def check() -> None:
    async with engine.connect() as conn:

        def get_cols(sync_conn: Any) -> list[dict[str, Any]]:
            return inspect(sync_conn).get_columns("radius_profiles")

        columns = await conn.run_sync(get_cols)
        for _c in columns:
            pass


if __name__ == "__main__":
    asyncio.run(check())
