# [2026-05-18] engineer@sistem.id
# CHANGE  : Create diagnostic script to view telemetry:nas:1:state from Redis DB 0
# REASON  : Verify the live SNMP uptime, CPU, memory, and latency metrics populate correctly.
# IMPACT  : Diagnostic visibility
# REF     : none

import asyncio
import json
from app.core.cache import cache

async def main():
    await cache.init_cache()
    if not cache.redis:
        print("Redis not available.")
        return
        
    val = await cache.get("telemetry:nas:1:state", db_index=1)
    if val:
        data = val
        print("Live Telemetry State for NAS 1 (20.10.10.26) in Redis DB 1:")
        for k, v in data.items():
            print(f"  {k}: {v}")
    else:
        print("telemetry:nas:1:state key not found in Redis DB 1.")
        
    schema_val = await cache.get("telemetry:nas:1:schema", db_index=1)
    if schema_val:
        schema_data = schema_val
        print(f"\nCached Schema for NAS 1 in Redis DB 1 (Length: {len(schema_data)}):")
        for item in schema_data[:5]:
            print(f"  OID: {item.get('oid')} | Key: {item.get('key')} | Name: {item.get('name')}")
        if len(schema_data) > 5:
            print(f"  ... and {len(schema_data) - 5} more items")
    else:
        print("\ntelemetry:nas:1:schema key not found in Redis DB 1.")
        
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
