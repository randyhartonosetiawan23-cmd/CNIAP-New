import asyncio
import sys
import os

# Add the current directory to sys.path to allow importing 'app'
sys.path.append(os.getcwd())

from app.db.session import AsyncSessionLocal
from app.domains.identity.models.user_model import AdminUser
from sqlalchemy import select

async def check_admins():
    print("--- [CNIAP] Super Admin Audit ---")
    async with AsyncSessionLocal() as db:
        stmt = select(AdminUser)
        result = await db.execute(stmt)
        users = result.scalars().all()
        
        if not users:
            print("No Admin users found!")
            return
            
        for u in users:
            print(f"Username:     {u.username}")
            print(f"Email:        {u.email}")
            print(f"Active:       {u.is_active}")
            print(f"Superuser:    {u.is_superuser}")
            print(f"Last Login:   {u.last_login_at}")
            print(f"Must Rotate:  {u.must_rotate_password}")
            print(f"ID:           {u.id}")
            print("-" * 30)

if __name__ == "__main__":
    asyncio.run(check_admins())
