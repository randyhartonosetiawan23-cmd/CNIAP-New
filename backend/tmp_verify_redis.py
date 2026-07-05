"""Verify Redis state."""

import asyncio
import json
from app.core.cache import cache


async def t():
    h = await cache.hgetall("cniap:nas:monitored", db_index=0)
    print(f"HASH: {h}")

    k = await cache.get("cniap:nas:1:icmp", db_index=0)
    print(f"ICMP: {k}")

    k2 = await cache.get("cniap:nas:1:icmp", db_index=0)
    if k2:
        if isinstance(k2, str):
            print(f"ICMP parsed: {json.loads(k2)}")
        else:
            print(f"ICMP dict: {k2}")


asyncio.run(t())
