
import asyncio
from app.domains.observability.services.zabbix_service import ZabbixClient

async def check_gkt_zabbix_broad():
    zabbix = ZabbixClient()
    hosts = await zabbix._call("host.get", {"filter": {"ip": "20.10.10.26"}, "output": ["hostid", "host"]})
    
    if hosts:
        hid = hosts[0]["hostid"]
        # Broad search for any items
        items = await zabbix._call("item.get", {
            "hostids": hid,
            "output": ["itemid", "name", "key_", "lastvalue"],
            "limit": 50
        })
        print(f"Total items found: {len(items)}")
        for item in items:
            if "net.if" in item['key_']:
                print(f"  MATCH: {item['name']} | Key: {item['key_']} | Val: {item['lastvalue']}")
            elif "system" in item['key_'] or "cpu" in item['key_']:
                print(f"  OTHER: {item['name']} | Key: {item['key_']} | Val: {item['lastvalue']}")

if __name__ == "__main__":
    asyncio.run(check_gkt_zabbix_broad())
