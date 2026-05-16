
import asyncio
import httpx
import os

# Use the internal docker network URL if running inside container, 
# but since I'm running via docker exec, I can just use 127.0.0.1 if it's bound.
# Or I can just import the service and run the method directly!

import sys
sys.path.append("/app")

from app.domains.observability.services.zabbix_service import zabbix_service

async def verify_fix():
    host_id = "10780" # The GKT host
    print(f"Testing get_advanced_bandwidth_report for host {host_id}...")
    try:
        report = await zabbix_service.get_advanced_bandwidth_report(host_id, period="30d")
        physical = report.get("physical", [])
        vlan = report.get("vlan", [])
        
        print(f"Physical series found: {len(physical)}")
        for p in physical:
            print(f"  - {p['name']}: {len(p['in'])} 'in' points, {len(p['out'])} 'out' points")
            
        print(f"VLAN series found: {len(vlan)}")
        
        if len(physical) > 0:
            print("✅ SUCCESS: Data retrieved from Zabbix!")
        else:
            print("❌ FAILURE: Still no data retrieved.")
            
    except Exception as e:
        print(f"Error during verification: {e}")

if __name__ == "__main__":
    asyncio.run(verify_fix())
