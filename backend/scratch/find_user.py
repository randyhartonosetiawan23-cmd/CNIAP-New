import asyncio

from app.db.session import engine
from sqlalchemy import text


async def find_user():
    async with engine.connect() as conn:
        res = await conn.execute(text("SELECT email, admin_role, failed_login_count, locked_until FROM admin_users WHERE email = 'admin@example.com'"))
        for row in res:
            print(row)

if __name__ == "__main__":
    asyncio.run(find_user())
