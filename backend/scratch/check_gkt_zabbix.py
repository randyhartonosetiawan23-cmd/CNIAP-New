
import asyncio
from app.domains.observability.services.zabbix_service import ZabbixClient

async def check_gkt_zabbix():
    zabbix = ZabbixClient()
    
    # Search for host by IP
    hosts = await zabbix._call("host.get", {"filter": {"ip": "20.10.10.26"}, "output": ["hostid", "host"]})
    print(f"Zabbix Hosts: {hosts}")
    
    if hosts:
        hid = hosts[0]["hostid"]
        # Check for net.if.in items (using wildcard search as per my previous fix)
        items = await zabbix._call("item.get", {
            "hostids": hid,
            "search": {"key_": "net.if.in"},
            "searchWildcardsEnabled": True,
            "output": ["itemid", "name", "key_", "lastvalue"]
        })
        print(f"Found {len(items)} network interface items in Zabbix for GKT.")
        for item in items[:10]:
            print(f"  {item['name']}: {item['lastvalue']} (Key: {item['key_']})")

if __name__ == "__main__":
    asyncio.run(check_gkt_zabbix())
