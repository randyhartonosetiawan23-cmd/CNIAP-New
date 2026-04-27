import asyncio
from app.database import async_session
from sqlalchemy import text

async def check():
    try:
        async with async_session() as session:
            res = await session.execute(text('SELECT nasname, shortname, secret FROM nas'))
            rows = res.all()
            print("Registered NAS devices:")
            for row in rows:
                print(f"IP: {row.nasname}, Name: {row.shortname}, Secret: {row.secret}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(check())
