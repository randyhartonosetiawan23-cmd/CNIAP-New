"""Check NAS 1 outage and Redis state."""

import asyncio
import json
import sys

sys.path.insert(0, "/app")

from app.core.cache import cache


async def check():
    r = cache.redis

    # Check NAS 1 ICMP state
    icmp = await r.get("cniap:nas:1:icmp")
    print(f"NAS 1 ICMP: {icmp}")

    # Check NAS 1 SNMP state
    snmp = await r.get("cniap:nas:1:snmp")
    print(f"NAS 1 SNMP: {snmp}")

    # Check all NAS monitored hash
    monitored = await r.hgetall("cniap:nas:monitored")
    print(f"\nMonitored NAS: {len(monitored)} entries")
    for k, v in sorted(monitored.items(), key=lambda x: int(x[0])):
        print(f"  ID={k} IP={v}")

    # Check some canonical channels
    for nas_id in [1, 84, 156, 157, 158]:
        icmp_raw = await r.get(f"cniap:nas:{nas_id}:icmp")
        if icmp_raw:
            data = json.loads(icmp_raw)
            print(
                f"  NAS {nas_id} ICMP: state={data.get('state')} reason={data.get('reason')} updated={data.get('updated_at', '?')[:19]}"
            )
        else:
            print(f"  NAS {nas_id} ICMP: NO DATA")


asyncio.run(check())
