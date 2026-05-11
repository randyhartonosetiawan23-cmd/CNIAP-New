import asyncio

# Import all models to ensure they are registered in SQLModel/SQLAlchemy registry
from app.db.session import AsyncSessionLocal
from app.domains.radius.schemas.radius_user import RadiusUserCreate
from app.domains.radius.services.radius_service import radius_service
from pydantic import SecretStr


async def create_test_user():
    async with AsyncSessionLocal() as session:
        user_in = RadiusUserCreate(
            username="TestUser",
            password=SecretStr("password"),
            groups=["Mahasiswa"],
            comment="Test User for Audit",
            custom_attributes=[],
        )
        try:
            user = await radius_service.create_user(session, user_in, "admin_audit")
            print(f"Created user: {user.username}")
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(create_test_user())
