
import asyncio
from uuid import uuid4
from datetime import datetime, UTC
from app.db.session import async_session_factory
from app.security.manager import get_password_hash
from app.domains.identity.models.user_model import AdminUser

async def main():
    username = "admin_recovery"
    password = "RecoveryPassword123!"
    email = "recovery@campus.nms"
    
    hashed = get_password_hash(password)
    
    async with async_session_factory() as s:
        # Create new user
        admin = AdminUser(
            public_id=uuid4(),
            username=username,
            email=email,
            hashed_password=hashed,
            full_name="Recovery Admin",
            admin_role="super_admin",
            is_active=True,
            is_deleted=False,
            require_password_change=True,
            created_at=datetime.now(UTC),
        )
        s.add(admin)
        try:
            await s.commit()
            print(f"SUCCESS: Created user '{username}' with password '{password}'")
        except Exception as e:
            print(f"ERROR: Failed to create user. Probably exists? Error: {e}")

if __name__ == "__main__":
    asyncio.run(main())
