import asyncio
import random
import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from app.db.session import AsyncSessionLocal
from app.domains.radius.models.radius_models import Nas, RadAcct, RadCheck
from app.domains.topology.models.topology import Site # Required for NAS mapper initialization

# [2026-05-02] Antigravity
# CHANGE  : Seed mock RADIUS accounting data for operational analysis
# REASON  : Enable testing of Node Performance Intelligence charts (Hourly/Daily/Weekly/Monthly)
# IMPACT  : radacct table population

async def seed_telemetry():
    async with AsyncSessionLocal() as session:
        from sqlalchemy import delete
        
        # 1. Get NAS

        res = await session.execute(select(Nas).filter(Nas.is_deleted == False))
        nas = res.scalars().first()
        
        if not nas:
            print("❌ No active NAS found in database. Please create a NAS first.")
            return

        print(f"📊 Seeding telemetry for NAS: {nas.nasname} ({nas.shortname})")

        # Cleanup existing data for this NAS to avoid duplicates/bloat
        print(f"🧹 Cleaning up existing radacct data for {nas.nasname}...")
        await session.execute(delete(RadAcct).where(RadAcct.nasipaddress == nas.nasname))
        await session.commit()


        # 2. Get or create a dummy user
        res = await session.execute(select(RadCheck))
        user = res.scalars().first()
        username = user.username if user else "test-user-01"
        
        if not user:
            print(f"👤 Creating dummy user: {username}")
            new_user = RadCheck(username=username, attribute="Cleartext-Password", value="password123")
            session.add(new_user)
            await session.commit()

        # 3. Generate sessions
        # We'll generate sessions across 4 scales:
        # - Hourly (last 24h)
        # - Daily (last 30d)
        # - Weekly (last 12w)
        # - Monthly (last 12m)
        
        now = datetime.now(timezone.utc)
        sessions_to_add = []

        def create_session(start_time, duration_mins, up_mb, down_mb):
            end_time = start_time + timedelta(minutes=duration_mins)
            unique_id = str(uuid.uuid4())
            return RadAcct(
                acctsessionid=unique_id[:16],
                acctuniqueid=unique_id,
                username=username,
                nasipaddress=nas.nasname,
                nas_name=nas.shortname,
                acctstarttime=start_time,
                acctstoptime=end_time,
                acctupdatetime=end_time,
                acctsessiontime=duration_mins * 60,
                acctinputoctets=int(up_mb * 1024 * 1024),
                acctoutputoctets=int(down_mb * 1024 * 1024),
                calledstationid="CNIAP-WIFI",
                callingstationid="00:11:22:33:44:55",
                servicetype="Framed-User",
                framedprotocol="PPP",
                framedipaddress=f"10.0.0.{random.randint(2, 254)}"
            )

        print("⌛ Generating historical data...")

        # Last 24 Hours (High density)
        for i in range(48): # 2 sessions per hour
            start = now - timedelta(hours=i/2)
            sessions_to_add.append(create_session(start, random.randint(15, 45), random.uniform(5, 50), random.uniform(20, 200)))

        # Last 30 Days
        for i in range(1, 31):
            for _ in range(3): # 3 sessions per day
                start = now - timedelta(days=i, hours=random.randint(0, 23))
                sessions_to_add.append(create_session(start, random.randint(30, 120), random.uniform(50, 200), random.uniform(200, 1000)))

        # Last 12 Months
        for i in range(1, 13):
            for _ in range(5): # 5 sessions per month
                start = now - timedelta(days=i*30, hours=random.randint(0, 23))
                sessions_to_add.append(create_session(start, random.randint(60, 240), random.uniform(100, 500), random.uniform(500, 5000)))

        print(f"🚀 Inserting {len(sessions_to_add)} records into radacct...")
        session.add_all(sessions_to_add)
        await session.commit()
        print("✅ Telemetry seeding complete.")

if __name__ == "__main__":
    asyncio.run(seed_telemetry())
