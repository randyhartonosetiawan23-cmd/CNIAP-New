
import asyncio
import httpx

ZABBIX_URL = "http://zabbix-web:8080/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASSWORD = "zabbix"

async def list_all_keys(host_id):
    async with httpx.AsyncClient() as client:
        # Login
        login_payload = {
            "jsonrpc": "2.0",
            "method": "user.login",
            "params": {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD},
            "id": 1
        }
        resp = await client.post(ZABBIX_URL, json=login_payload)
        token = resp.json()["result"]
        
        # Get All Items for host
        items_payload = {
            "jsonrpc": "2.0",
            "method": "item.get",
            "params": {
                "hostids": [host_id],
                "output": ["key_", "name"]
            },
            "id": 2
        }
        headers = {"Authorization": f"Bearer {token}"}
        resp = await client.post(ZABBIX_URL, json=items_payload, headers=headers)
        items = resp.json().get("result", [])
        print(f"Total items for host {host_id}: {len(items)}")
        
        if_items = [i for i in items if "if" in i["key_"].lower() or "interface" in i["name"].lower()]
        print(f"Found {len(if_items)} interface-related items:")
        for i in if_items:
            print(f"Key: {i['key_']}, Name: {i['name']}")

if __name__ == "__main__":
    host_id = "10780"
    asyncio.run(list_all_keys(host_id))
