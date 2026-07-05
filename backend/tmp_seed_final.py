"""Seed Redis with monitored NAS device list."""

import asyncio
import json
from app.core.cache import cache
from app.core.config import settings


MONITORED_KEY = "cniap:nas:monitored"

NAS_DEVICES = {
    "1": "20.10.10.26",
    "84": "20.10.10.6",
    "156": "20.10.10.10",
    "157": "20.10.10.14",
    "158": "10.10.10.99",
    "159": "20.10.10.18",
    "160": "10.10.10.102",
}


async def seed():
    # Initialize cache connection
    await cache.init_cache()

    # Write NAS device list as hash mapping
    await cache.hset(MONITORED_KEY, NAS_DEVICES, db_index=0)
    print(f"Written {len(NAS_DEVICES)} devices to hash")

    # Write initial canonical channel states (healthy baseline)
    for nas_id, ip in NAS_DEVICES.items():
        for signal in ["icmp", "snmp", "radius", "flow", "dns"]:
            key = f"cniap:nas:{nas_id}:{signal}"
            state = {
                "state": "healthy",
                "reason": "seeded_baseline",
                "is_online": True,
            }
            await cache.set(key, state, ttl=300, db_index=0)
        print(f"  NAS {nas_id} ({ip}): canonical channels seeded")

    # Verify
    h = await cache.hgetall(MONITORED_KEY, db_index=0)
    print(f"\nVerified hash: {len(h)} entries")
    for nas_id, ip in sorted(h.items(), key=lambda x: int(x[0])):
        print(f"  NAS {nas_id}: {ip}")

    k = await cache.get("cniap:nas:1:icmp", db_index=0)
    print(f"\nSample key cniap:nas:1:icmp: {k}")

    await cache.close()
    print("\nRedis seeding complete!")


asyncio.run(seed())
