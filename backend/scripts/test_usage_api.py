import asyncio
from app.db.session import AsyncSessionLocal
from app.domains.radius.services.radius_service import RadiusService
from app.domains.topology.models.topology import Site # Required for NAS mapper initialization

async def test_api():
    async with AsyncSessionLocal() as session:
        service = RadiusService()
        print("Testing get_network_usage_stats for 10.200.0.254 (hour)...")
        res = await service.get_network_usage_stats(session, granularity="hour", nas_ip="10.200.0.254")
        print(f"Results: {len(res)}")
        for r in res[:3]:
            print(r)

if __name__ == "__main__":
    asyncio.run(test_api())
