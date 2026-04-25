import asyncio

from app.db.session import async_session_factory
from sqlalchemy import text


async def check_schema() -> None:
    async with async_session_factory() as session:
        res = await session.execute(
            text(
                "SELECT column_name FROM information_schema.columns WHERE table_name = 'radius_profiles'",
            ),
        )
        [r[0] for r in res.fetchall()]


if __name__ == "__main__":
    asyncio.run(check_schema())
