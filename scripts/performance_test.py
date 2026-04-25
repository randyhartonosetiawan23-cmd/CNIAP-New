import asyncio
import time
import random
from datetime import datetime, timedelta, timezone
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel import select

# Mocking app structures for standalone test
import sys
import os
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.append(ROOT_DIR)

# Load ENV from dev environment before any app imports
from dotenv import load_dotenv
# Order matters: backend.env might override common ones, infrastructure has the secrets
load_dotenv(os.path.join(ROOT_DIR, 'deployment/environments/dev/infrastructure.env'))
load_dotenv(os.path.join(ROOT_DIR, 'deployment/environments/dev/backend.env'))
load_dotenv(os.path.join(ROOT_DIR, 'deployment/.env'))

# Host-side overrides for container names
os.environ['POSTGRES_SERVER'] = 'localhost'
os.environ['REDIS_HOST'] = 'localhost'
os.environ['RABBITMQ_HOST'] = 'localhost'
os.environ['DB_SSL_ROOT_CERT'] = os.path.join(ROOT_DIR, 'backend/root.crt')

from app.domains.radius.models import RadAcct, RadCheck
# Import topology models to fix relationship resolution (Site, Rack, Room)
try:
    from app.domains.topology.models.topology import Rack, Room, Site
except ImportError:
    pass

from app.domains.radius.services.quota_service import quota_service
from app.domains.radius.services.radius_coa_service import radius_coa_service

DATABASE_URL = os.getenv('SQLALCHEMY_DATABASE_URI', 'postgresql+asyncpg://postgres:postgres@localhost:5432/db_cniap').replace('@db:', '@localhost:')
# Ensure we don't have double ssl settings if we are switching to localhost
if '?ssl=' in DATABASE_URL and 'localhost' in DATABASE_URL:
     DATABASE_URL = DATABASE_URL.split('?')[0] # Simplify for direct dev access if certs are tricky

print(f"[*] Using DATABASE_URL: {DATABASE_URL}")

engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def seed_performance_data(count: int = 1000):
    """Seed the database with high-volume session data for testing."""
    print(f"[*] Seeding {count} dummy sessions...")
    now = datetime.now(timezone.utc)
    async with AsyncSessionLocal() as session:
        for i in range(count):
            username = f"perf_user_{i:04d}"
            # Add RadCheck entry if not exists
            check = await session.execute(select(RadCheck).where(RadCheck.username == username))
            if not check.scalars().first():
                session.add(RadCheck(username=username, attribute="Cleartext-Password", op=":=", value="perf_pass"))
            
            start_time = now - timedelta(hours=1)
            
            # Add open RadAcct session
            session.add(RadAcct(
                acctsessionid=f"SESS_{i:04d}_{int(now.timestamp())}",
                acctuniqueid=f"{random.getrandbits(64):016x}",
                username=username,
                nasipaddress="10.0.0.1",
                nasportid="1",
                acctstarttime=start_time,
                acctupdatetime=now,
                acctinputoctets=random.randint(100*1024*1024, 2*1024*1024*1024), # 100MB to 2GB
                acctoutputoctets=random.randint(100*1024*1024, 2*1024*1024*1024),
            ))
        await session.commit()
    print("[+] Seeding complete.")

async def test_quota_throughput():
    """Test the throughput of QuotaService enforcement."""
    print("[*] Testing QuotaService throughput...")
    start_time = time.time()
    async with AsyncSessionLocal() as session:
        stats = await quota_service.enforce_quotas(session)
    elapsed = time.time() - start_time
    print(f"[+] Quota enforcement took {elapsed:.2f} seconds.")
    print(f"[+] Result: {stats}")

async def test_coa_concurrency(count: int = 100):
    """Simulate concurrent CoA requests."""
    print(f"[*] Simulating {count} concurrent CoA requests...")
    tasks = []
    
    async def single_coa(username: str):
        async with AsyncSessionLocal() as session:
            try:
                # We won't actually hit a NAS here, it will just publish to RabbitMQ and Log
                await radius_coa_service.disconnect_user(session, username)
                return True
            except Exception as e:
                print(f"[!] Error for {username}: {e}")
                return False

    start_time = time.time()
    for i in range(count):
        tasks.append(single_coa(f"perf_user_{i:04d}"))
    
    results = await asyncio.gather(*tasks)
    elapsed = time.time() - start_time
    
    success_count = sum(1 for r in results if r)
    print(f"[+] CoA Concurrency Test: {success_count}/{count} succeeded in {elapsed:.2f}s")
    print(f"[+] Rate: {count/elapsed:.2f} req/s")

async def refresh_views():
    """Manual refresh of continuous aggregates for immediate test data."""
    print("[*] Refreshing TimescaleDB Continuous Aggregates...")
    async with AsyncSessionLocal() as session:
        from sqlalchemy import text
        await session.execute(text("CALL refresh_continuous_aggregate('radacct_hourly_usage', NULL, NULL);"))
        await session.execute(text("CALL refresh_continuous_aggregate('radacct_daily_usage', NULL, NULL);"))
        await session.commit()
    print("[+] Views refreshed.")

async def main():
    await seed_performance_data(1000)
    await refresh_views()
    await test_quota_throughput()
    await test_coa_concurrency(500)
    
if __name__ == "__main__":
    asyncio.run(main())
