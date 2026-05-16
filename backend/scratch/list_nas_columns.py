import asyncio
import sys

import asyncpg

sys.path.append("/home/ict-sysadmin/cniap-project/backend")
from app.core.config import settings


async def main():
    uri = settings.sqlalchemy_database_uri.replace('postgresql+asyncpg://', 'postgresql://')
    conn = await asyncpg.connect(uri)
    rows = await conn.fetch("SELECT column_name FROM information_schema.columns WHERE table_name = 'nas'")
    for row in rows:
        print(row['column_name'])
    await conn.close()

if __name__ == "__main__":
    asyncio.run(main())
