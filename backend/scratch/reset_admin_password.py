import asyncio
import sys
import os

# Add the current directory to sys.path
sys.path.append(os.getcwd())

from app.db.session import AsyncSessionLocal
from app.domains.identity.models.user_model import AdminUser
from app.security.manager import get_password_hash
from sqlalchemy import select

async def reset_password(username: str, new_password: str):
    print(f"--- [CNIAP] Password Reset: {username} ---")
    async with AsyncSessionLocal() as db:
        stmt = select(AdminUser).filter(AdminUser.username == username)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()
        
        if not user:
            print(f"Error: User '{username}' not found!")
            return
            
        hashed_password = get_password_hash(new_password)
        user.hashed_password = hashed_password
        
        # Reset security flags to allow immediate login
        user.must_rotate_password = False
        user.require_password_change = False
        user.is_active = True
        
        await db.commit()
        print(f"✅ Success: Password for '{username}' has been reset.")
        print(f"New Password: {new_password}")
        print("Note: Rotation and Change-Required flags have been cleared.")

if __name__ == "__main__":
    # Define target
    TARGET_USER = "admin_core"
    NEW_PASS = "DevAdmin@Cniap2025!"
    
    asyncio.run(reset_password(TARGET_USER, NEW_PASS))
