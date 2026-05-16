
import asyncio
import httpx

ZABBIX_URL = "http://zabbix-web:8080/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASSWORD = "zabbix"

async def test_search(host_id):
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
        
        # Test 1: "net.if"
        payload1 = {
            "jsonrpc": "2.0",
            "method": "item.get",
            "params": {
                "hostids": [host_id],
                "search": {"key_": "net.if"},
                "searchWildcardsEnabled": True,
                "output": ["itemid", "key_"]
            },
            "id": 2
        }
        headers = {"Authorization": f"Bearer {token}"}
        resp1 = await client.post(ZABBIX_URL, json=payload1, headers=headers)
        print(f"Search 'net.if' count: {len(resp1.json().get('result', []))}")
        
        # Test 2: "net.if*"
        payload2 = {
            "jsonrpc": "2.0",
            "method": "item.get",
            "params": {
                "hostids": [host_id],
                "search": {"key_": "net.if*"},
                "searchWildcardsEnabled": True,
                "output": ["itemid", "key_"]
            },
            "id": 3
        }
        resp2 = await client.post(ZABBIX_URL, json=payload2, headers=headers)
        print(f"Search 'net.if*' count: {len(resp2.json().get('result', []))}")

        # Test 3: No wildcards
        payload3 = {
            "jsonrpc": "2.0",
            "method": "item.get",
            "params": {
                "hostids": [host_id],
                "search": {"key_": "net.if"},
                "output": ["itemid", "key_"]
            },
            "id": 4
        }
        resp3 = await client.post(ZABBIX_URL, json=payload3, headers=headers)
        print(f"Search 'net.if' (no wildcards) count: {len(resp3.json().get('result', []))}")

if __name__ == "__main__":
    host_id = "10780"
    asyncio.run(test_search(host_id))
