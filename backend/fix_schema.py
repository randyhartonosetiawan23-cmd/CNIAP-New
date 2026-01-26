import asyncio

from app.db.session import async_session_factory
from sqlalchemy import text


async def fix_schema() -> None:
    async with async_session_factory() as db:
        try:
            await db.execute(
                text(
                    "ALTER TABLE nas ADD COLUMN IF NOT EXISTS snmp_version VARCHAR DEFAULT 'v2c';"
                )
            )
            await db.execute(
                text(
                    "ALTER TABLE nas ADD COLUMN IF NOT EXISTS snmp_port INTEGER DEFAULT 161;"
                )
            )
            await db.execute(
                text(
                    "ALTER TABLE nas ADD COLUMN IF NOT EXISTS community VARCHAR DEFAULT 'public';"
                )
            )
            await db.commit()
        except Exception:
            await db.rollback()


if __name__ == "__main__":
    asyncio.run(fix_schema())
