import asyncio
from app.core.security import create_access_token
from app.db.session import SessionLocal
from datetime import timedelta
import httpx

async def main():
    token = create_access_token(data={"sub": "admin@sistem.id", "role": "superadmin"}, expires_delta=timedelta(minutes=15))
    print("TOKEN:", token)
    
    async with httpx.AsyncClient() as client:
        resp = await client.get("http://localhost:8000/api/v1/radius/users", headers={"Authorization": f"Bearer {token}"})
        print(resp.status_code)
        print(resp.text)

asyncio.run(main())
