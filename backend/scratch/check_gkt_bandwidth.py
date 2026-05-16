
import asyncio
from app.domains.observability.services.zabbix_service import ZabbixClient

async def check_gkt_bandwidth_items():
    zabbix = ZabbixClient()
    hosts = await zabbix._call("host.get", {"filter": {"ip": "20.10.10.26"}, "output": ["hostid", "host"]})
    
    if hosts:
        hid = hosts[0]["hostid"]
        # Search for bandwidth items
        items = await zabbix._call("item.get", {
            "hostids": hid,
            "search": {"key_": "net.if.in*"},
            "searchWildcardsEnabled": True,
            "output": ["itemid", "name", "key_", "lastvalue"]
        })
        print(f"Bandwidth items found: {len(items)}")
        for item in items:
            if "[" in item['key_'] and ("Octets" in item['key_'] or "bps" in item['key_']):
                 print(f"  {item['name']} | Key: {item['key_']} | Val: {item['lastvalue']}")

if __name__ == "__main__":
    asyncio.run(check_gkt_bandwidth_items())
