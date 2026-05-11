import asyncio

from app.db.session import AsyncSessionLocal
from sqlalchemy import text


async def main():
    async with AsyncSessionLocal() as session:
        # Menambahkan data sesi palsu (dummy session) agar perhitungan Session-Count > 0
        await session.execute(text("""
            INSERT INTO radacct (
                acctsessionid, 
                acctuniqueid, 
                username, 
                groupname,
                realm,
                nasipaddress,
                nasportid,
                nasporttype,
                acctstarttime,
                acctupdatetime,
                acctstoptime,
                acctinterval,
                acctsessiontime,
                acctauthentic,
                connectinfo_start,
                connectinfo_stop,
                acctinputoctets,
                acctoutputoctets,
                calledstationid,
                callingstationid,
                acctterminatecause,
                servicetype,
                framedprotocol,
                framedipaddress
            ) VALUES (
                'session-robust-000', 
                'session-robust-000-unique',
                'sim-user-robust', 
                '', '',
                '20.10.10.26', '', '',
                NOW(), NULL, NULL, 0, 0, '', '', '', 0, 0,
                'AA:BB:CC:00:00:00',
                'AA:BB:CC:00:00:00',
                '', '', '',
                '10.20.0.100'
            )
        """))
        await session.commit()
        print("DUMMY SESSION INSERTED FOR sim-user-robust")

if __name__ == "__main__":
    asyncio.run(main())
