
import asyncio
import httpx
from datetime import datetime, UTC

ZABBIX_URL = "http://zabbix-web:8080/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASSWORD = "zabbix"

async def check_usage(host_id):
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
        
        # Get Items for host
        items_payload = {
            "jsonrpc": "2.0",
            "method": "item.get",
            "params": {
                "hostids": [host_id],
                "search": {"key_": "net.if"},
                "searchWildcardsEnabled": True,
                "output": ["itemid", "name", "key_", "value_type"]
            },
            "id": 2
        }
        headers = {"Authorization": f"Bearer {token}"}
        resp = await client.post(ZABBIX_URL, json=items_payload, headers=headers)
        items = resp.json().get("result", [])
        print(f"Total net.if items: {len(items)}")
        
        if not items:
            return
            
        item_ids = [i["itemid"] for i in items]
        
        # Check for trends (last 30 days)
        time_from = int(datetime.now(UTC).timestamp() - (30 * 86400))
        trends_payload = {
            "jsonrpc": "2.0",
            "method": "trend.get",
            "params": {
                "itemids": item_ids,
                "time_from": time_from,
                "output": ["itemid", "clock", "value_avg"]
            },
            "id": 3
        }
        resp = await client.post(ZABBIX_URL, json=trends_payload, headers=headers)
        trends = resp.json().get("result", [])
        print(f"Total trend points: {len(trends)}")
        
        # If no trends, check history
        if not trends:
            print("No trends found, checking history (last 24h)...")
            time_from = int(datetime.now(UTC).timestamp() - (24 * 3600))
            history_payload = {
                "jsonrpc": "2.0",
                "method": "history.get",
                "params": {
                    "history": 3, # Float/Int
                    "itemids": item_ids,
                    "time_from": time_from,
                    "output": ["itemid", "clock", "value"],
                    "limit": 10
                },
                "id": 4
            }
            resp = await client.post(ZABBIX_URL, json=history_payload, headers=headers)
            history = resp.json().get("result", [])
            print(f"Total history points: {len(history)}")

if __name__ == "__main__":
    import sys
    host_id = "10780" # From previous check
    asyncio.run(check_usage(host_id))
