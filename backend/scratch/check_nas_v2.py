import asyncio
import sys
import os

# Add current directory to path
sys.path.append(os.getcwd())

from app.db.session import async_session
from sqlalchemy import text

async def check():
    try:
        async with async_session() as session:
            res = await session.execute(text('SELECT nasname, shortname, secret FROM nas'))
            rows = res.all()
            print("Registered NAS devices in DB:")
            for row in rows:
                print(f"IP: {row.nasname}, Name: {row.shortname}, Secret: {row.secret}")
            
            if not any(row.nasname == '20.10.10.26' for row in rows):
                print("\nWARNING: 20.10.10.26 is NOT registered in the database!")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(check())
