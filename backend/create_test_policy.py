import asyncio

from app.db.session import AsyncSessionLocal
from app.domains.policy.models.policy import PolicyEffect, PolicyRule, PolicyScope


async def create():
    async with AsyncSessionLocal() as session:
        # Check if exists
        from sqlalchemy import select
        stmt = select(PolicyRule).where(PolicyRule.slug == 'test-block')
        result = await session.execute(stmt)
        if result.scalar_one_or_none():
            print("Test rule already exists")
            return

        rule = PolicyRule(
            name='Test Block',
            slug='test-block',
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.DENY,
            priority=10,
            conditions={'rules': [{'field': 'dst_ip', 'operator': 'eq', 'value': '8.8.8.8'}]},
        )
        session.add(rule)
        await session.commit()
        print('Test rule created')

if __name__ == "__main__":
    asyncio.run(create())
