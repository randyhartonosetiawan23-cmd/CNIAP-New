import asyncio
import os
import sys

# Add backend to path
sys.path.append(os.path.join(os.getcwd(), 'backend'))

from app.domains.observability.services.zabbix_service import ZabbixClient

async def f():
    client = ZabbixClient()
    hosts = await client.get_hosts({'host': '20.10.10.26'})
    print(f"--- ZABBIX HOST CHECK ---")
    print(hosts)

if __name__ == "__main__":
    asyncio.run(f())
