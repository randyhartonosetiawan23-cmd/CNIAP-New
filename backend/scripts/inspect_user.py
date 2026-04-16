
import asyncio
from app.db.session import async_session_factory
from sqlalchemy import text
from datetime import datetime

async def main():
    async with async_session_factory() as s:
        r = await s.execute(text("SELECT username, email, created_at, created_by, extra_data FROM admin_users WHERE username = 'test_admin'"))
        user = r.fetchone()
        if user:
            print(f"User: {user[0]}")
            print(f"Email: {user[1]}")
            print(f"Created At: {user[2]}")
            print(f"Created By: {user[3]}")
            print(f"Extra Data: {user[4]}")
        else:
            print("User test_admin not found (maybe deleted?)")

if __name__ == "__main__":
    asyncio.run(main())
