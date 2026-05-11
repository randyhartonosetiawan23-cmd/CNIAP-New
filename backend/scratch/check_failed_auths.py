import asyncio

from app.db.session import AsyncSessionLocal
from app.domains.radius.models.radius_models import (
    RadPostAuth,
)
from sqlmodel import desc, select


async def check_failed_auths():
    async with AsyncSessionLocal() as session:
        print("Checking recent RADIUS authentication failures...\n")
        stmt = select(RadPostAuth).where(RadPostAuth.reply == "Access-Reject").order_by(desc(RadPostAuth.authdate)).limit(10)
        result = await session.execute(stmt)
        failures = result.scalars().all()

        if not failures:
            print("No recent Access-Reject found.")
            return

        print(f"{'Username':<20} {'Time':<20} {'Reason':<10}")
        print("-" * 50)
        for f in failures:
            print(f"{f.username:<20} {f.authdate.strftime('%Y-%m-%d %H:%M'):<20} {f.reply:<10}")

if __name__ == "__main__":
    asyncio.run(check_failed_auths())
