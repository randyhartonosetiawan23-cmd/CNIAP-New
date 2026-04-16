import asyncio

from app.db.session import AsyncSessionLocal
from app.domains.identity.services.user_service import user_service


async def main() -> None:
    async with AsyncSessionLocal() as db:
        user = await user_service.get_by_email(db, email="admin@campus.nms")
        if not user:
            print("Admin user NOT found")  # noqa: T201
        else:
            print(f"Admin user exists: {user.email}")  # noqa: T201
            # Ensure password is correct if possible, or assume standard test credentials


if __name__ == "__main__":
    asyncio.run(main())
