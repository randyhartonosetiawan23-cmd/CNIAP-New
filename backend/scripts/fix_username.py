
import asyncio
from app.db.session import async_session_factory
from sqlalchemy import text

async def main():
    async with async_session_factory() as s:
        # Rename user
        await s.execute(text("UPDATE admin_users SET username='admin_core', email='admin@campus.nms', full_name='System Administrator' WHERE username='test_admin'"))
        await s.commit()
        print("SUCCESS: Renamed 'test_admin' back to 'admin_core'.")

if __name__ == "__main__":
    asyncio.run(main())
