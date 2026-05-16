
import asyncio
from sqlalchemy import text
from app.db.session import async_session_factory

async def check_dns():
    async with async_session_factory() as session:
        try:
            r1 = await session.execute(text("SELECT count(*) FROM traffic_dns_logs"))
            raw_count = r1.scalar()
            
            r2 = await session.execute(text("SELECT count(*) FROM traffic_dns_hourly"))
            agg_count = r2.scalar()
            
            print(f"Raw DNS Logs: {raw_count}")
            print(f"Aggregated DNS Stats: {agg_count}")
            
            if raw_count > 0:
                print("\nLast 5 Raw Logs:")
                r3 = await session.execute(text("SELECT timestamp, client_ip, domain, query_type FROM traffic_dns_logs ORDER BY timestamp DESC LIMIT 5"))
                for row in r3.all():
                    print(f"  {row.timestamp} | {row.client_ip} | {row.domain} | {row.query_type}")
            
            if agg_count > 0:
                print("\nTop 5 Aggregated Domains (Last Hour):")
                r4 = await session.execute(text("SELECT domain, hit_count FROM traffic_dns_hourly ORDER BY hour DESC, hit_count DESC LIMIT 5"))
                for row in r4.all():
                    print(f"  {row.domain}: {row.hit_count} hits")
                    
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(check_dns())
