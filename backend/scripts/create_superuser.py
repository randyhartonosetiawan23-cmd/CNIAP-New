
import asyncio
import logging
from app.core.init_superadmin import ensure_superadmin_exists
from app.db.session import async_session_factory
from sqlalchemy import text

# Configure logging to stdout
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async def main():
    logger.info("Starting manual superadmin creation...")
    
    # Check count before
    async with async_session_factory() as s:
        r = await s.execute(text('SELECT count(*) FROM admin_users'))
        count = r.scalar()
        logger.info(f"Current admin count: {count}")

    # Run creation
    await ensure_superadmin_exists()
    
    # Check count after
    async with async_session_factory() as s:
        r = await s.execute(text('SELECT count(*) FROM admin_users'))
        count = r.scalar()
        logger.info(f"Final admin count: {count}")

if __name__ == "__main__":
    asyncio.run(main())
