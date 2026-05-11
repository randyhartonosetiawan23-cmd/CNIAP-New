import asyncio

from app.db.session import AsyncSessionLocal
from app.domains.policy.models.policy import PolicyRule
from sqlalchemy import select


async def check():
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(PolicyRule))
        rules = result.scalars().all()
        print(f'Total rules in DB: {len(rules)}')
        for r in rules:
            print(f'Rule: {r.name}, active={r.is_active}, deleted={r.is_deleted}, effective={r.is_effective()}')

if __name__ == "__main__":
    asyncio.run(check())
