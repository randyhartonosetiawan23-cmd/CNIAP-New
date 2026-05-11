import asyncio

from app.db.session import engine
from app.security.manager import get_password_hash
from sqlalchemy import text


async def reset_password():
    new_password = "DevAdmin@Cniap2025!"
    hashed = get_password_hash(new_password)
    async with engine.connect() as conn:
        await conn.execute(
            text("UPDATE admin_users SET hashed_password = :h, failed_login_count = 0, locked_until = NULL WHERE email = 'admin@example.com'"),
            {"h": hashed},
        )
        await conn.commit()
    print("Password reset successful")

if __name__ == "__main__":
    asyncio.run(reset_password())
