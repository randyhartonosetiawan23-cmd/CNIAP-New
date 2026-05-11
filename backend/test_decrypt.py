import asyncio

from app.db.session import session_scope
from app.domains.radius.models import Nas
from sqlalchemy import select


async def main():
    async with session_scope() as session:
        stmt = select(Nas).where(Nas.nasname == "20.10.10.26")
        res = await session.execute(stmt)
        nas = res.scalars().first()
        if nas:
            print(f"NAS: {nas.nasname}")
            print(f"Community (raw): {nas.community}")
            from app.security.encryption import field_encryption
            print(f"Community (manual decrypt): {field_encryption.decrypt(nas.community) if nas.community else 'None'}")
        else:
            print("NAS 20.10.10.26 not found")

if __name__ == "__main__":
    asyncio.run(main())
