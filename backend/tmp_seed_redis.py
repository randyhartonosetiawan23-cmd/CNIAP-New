"""Seed Redis with monitored NAS device list using project's cache module."""

import asyncio
import json
from app.core.cache import cache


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
    # Write NAS device list as hash mapping
    await cache.hset(MONITORED_KEY, NAS_DEVICES, db_index=0)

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
    result = await cache.hgetall(MONITORED_KEY, db_index=0)
    print(f"\nVerified {len(result)} NAS devices in Redis:")
    for nas_id, ip in sorted(result.items(), key=lambda x: int(x[0])):
        print(f"  NAS {nas_id}: {ip}")

    print("\nRedis seeding complete!")


asyncio.run(seed())
