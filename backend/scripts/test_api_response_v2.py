import httpx
import asyncio
from app.main import app
from app.api import deps
from app.domains.identity.models.user_model import AdminUser, AdminRole
import uuid

# Mock user
mock_user = AdminUser(
    id=1,
    public_id=uuid.uuid4(),
    username="admin",
    admin_role=AdminRole.SUPER_ADMIN,
    is_superuser=True,
    is_active=True
)

async def mock_get_current_user():
    return mock_user

async def test():
    app.dependency_overrides[deps.get_current_user] = mock_get_current_user
    
    async with httpx.AsyncClient(app=app, base_url="http://test") as client:
        response = await client.get("/api/v1/radius/stats/network/trends?granularity=hour&nas_ip=10.200.0.254")
        print(f"Status: {response.status_code}")
        print(f"Body: {response.text}")

if __name__ == "__main__":
    asyncio.run(test())
