import asyncio
from sqlalchemy import select, delete
from app.core.database import AsyncSessionLocal
from app.domains.radius.models.radcheck import RadCheck

async def fix_ujicoba():
    async with AsyncSessionLocal() as session:
        # Delete all existing records for ujicoba to avoid conflicts
        await session.execute(delete(RadCheck).where(RadCheck.username.ilike("ujicoba")))
        
        # Add fresh cleartext password record
        session.add(
            RadCheck(
                username="ujicoba",
                attribute="Cleartext-Password",
                op=":=",
                value="ujicoba123",
                created_by="system_fix"
            )
        )
        await session.commit()
        print("Fixed ujicoba password in DB.")

if __name__ == "__main__":
    asyncio.run(fix_ujicoba())
