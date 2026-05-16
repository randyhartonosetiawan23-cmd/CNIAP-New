
import asyncio
import httpx
import os

ZABBIX_URL = "http://zabbix-web:8080/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASSWORD = "zabbix"

async def check_hosts():
    async with httpx.AsyncClient() as client:
        # Login
        login_payload = {
            "jsonrpc": "2.0",
            "method": "user.login",
            "params": {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD},
            "id": 1
        }
        resp = await client.post(ZABBIX_URL, json=login_payload)
        res_json = resp.json()
        if "error" in res_json:
            print(f"Login Error: {res_json['error']}")
            return
        token = res_json["result"]
        
        # Get Hosts (Modern Zabbix 6.4+ style)
        hosts_payload = {
            "jsonrpc": "2.0",
            "method": "host.get",
            "params": {
                "output": ["hostid", "host", "name"],
                "selectInterfaces": ["ip"]
            },
            "id": 2
        }
        headers = {"Authorization": f"Bearer {token}"}
        resp = await client.post(ZABBIX_URL, json=hosts_payload, headers=headers)
        res_json = resp.json()
        if "error" in res_json:
            print(f"Host Get Error: {res_json['error']}")
            return
            
        hosts = res_json.get("result", [])
        print(f"Total Hosts in Zabbix: {len(hosts)}")
        for h in hosts:
            ifaces = h.get("interfaces", [])
            ip = ifaces[0].get("ip", "N/A") if ifaces else "N/A"
            print(f"ID: {h['hostid']}, Host: {h['host']}, Name: {h['name']}, IP: {ip}")

if __name__ == "__main__":
    asyncio.run(check_hosts())
