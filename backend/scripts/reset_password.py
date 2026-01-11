
import asyncio
from app.db.session import async_session_factory
from app.security.manager import get_password_hash
from sqlalchemy import text

async def main():
    new_pass = "DevAdmin@Cniap2025!"
    hashed = get_password_hash(new_pass)
    print(f"New Hash: {hashed}")
    
    async with async_session_factory() as s:
        # Get username first
        r = await s.execute(text("SELECT username FROM admin_users"))
        users = r.fetchall()
        print(f"Found users: {[u[0] for u in users]}")

        # Update ALL admins for simplicity in this recovery scenario
        await s.execute(text("UPDATE admin_users SET hashed_password = :h, require_password_change = true"), {"h": hashed})
        await s.commit()
        print("Password updated for all admins to: DevAdmin@Cniap2025!")

if __name__ == "__main__":
    asyncio.run(main())
