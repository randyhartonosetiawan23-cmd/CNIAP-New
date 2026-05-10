import asyncio
from sqlalchemy import text
from app.db.session import SessionLocal

async def main():
    async with SessionLocal() as session:
        # Get MikroTik NAS
        res = await session.execute(text("SELECT nasname, shortname, secret, type FROM nas WHERE type = 'mikrotik' LIMIT 1"))
        nas = res.first()
        if not nas:
            print("No MikroTik NAS found")
            return
        
        print(f"NAS_IP: {nas.nasname}")
        print(f"NAS_SECRET: {nas.secret}")
        
        # Get an active session for this NAS
        res = await session.execute(text("""
            SELECT username, acctsessionid, framedipaddress, callingstationid 
            FROM radacct 
            WHERE acctstoptime IS NULL 
              AND nasipaddress = :nas_ip
            LIMIT 1
        """), {"nas_ip": nas.nasname})
        session_data = res.first()
        
        if not session_data:
            print("No active sessions found for this NAS")
            return
            
        print(f"USER: {session_data.username}")
        print(f"SESSION_ID: {session_data.acctsessionid}")
        print(f"FRAMED_IP: {session_data.framedipaddress}")
        print(f"MAC: {session_data.callingstationid}")

if __name__ == "__main__":
    asyncio.run(main())
