"""Check NAS Redis state."""

import asyncio
import json
import sys

sys.path.insert(0, "/app")

from app.core.cache import cache


async def check():
    await cache.connect()
    r = cache.redis

    # Check all NAS monitored hash
    monitored = await r.hgetall("cniap:nas:monitored")
    print(f"Monitored NAS: {len(monitored)} entries")
    for k, v in sorted(monitored.items(), key=lambda x: int(x[0])):
        print(f"  ID={k} IP={v}")

    # Check canonical channels
    print("\nCanonical ICMP channels:")
    for nas_id in [1, 84, 156, 157, 158, 159, 160]:
        icmp_raw = await r.get(f"cniap:nas:{nas_id}:icmp")
        if icmp_raw:
            data = json.loads(icmp_raw)
            print(
                f"  NAS {nas_id}: state={data.get('state')}, reason={data.get('reason', '?')[:40]}, updated={data.get('updated_at', '?')[:19]}"
            )
        else:
            print(f"  NAS {nas_id}: NO DATA")

    # Check NATS connectivity from Go engine side
    print("\nRedis total keys matching cniap:nas:*:")
    keys = []
    async for key in r.scan_iter(match="cniap:nas:*", count=200):
        keys.append(key)
    print(f"  Total: {len(keys)} keys")


asyncio.run(check())
