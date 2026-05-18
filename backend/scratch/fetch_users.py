import asyncio
import httpx

async def main():
    async with httpx.AsyncClient() as client:
        # 1. Login
        resp = await client.post("http://localhost:8000/api/v1/auth/login", data={"username": "admin@cniap.local", "password": "SuperAdminPassword123!"})
        token = resp.json()["access_token"]
        
        # 2. Fetch users
        resp2 = await client.get("http://localhost:8000/api/v1/radius/users", headers={"Authorization": f"Bearer {token}"})
        print(resp2.text)

asyncio.run(main())
