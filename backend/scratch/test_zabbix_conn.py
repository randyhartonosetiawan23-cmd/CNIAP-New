
import asyncio
import httpx
import os

ZABBIX_URL = "http://zabbix-web:8080/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASSWORD = "zabbix"

async def test_zabbix():
    payload = {
        "jsonrpc": "2.0",
        "method": "apiinfo.version",
        "params": {},
        "id": 1
    }
    
    async with httpx.AsyncClient() as client:
        try:
            print(f"Connecting to {ZABBIX_URL}...")
            response = await client.post(ZABBIX_URL, json=payload, timeout=10)
            print(f"Status: {response.status_code}")
            print(f"Response: {response.text}")
            
            # Try login
            login_payload = {
                "jsonrpc": "2.0",
                "method": "user.login",
                "params": {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD},
                "id": 2
            }
            response = await client.post(ZABBIX_URL, json=login_payload, timeout=10)
            print(f"Login Status: {response.status_code}")
            print(f"Login Response: {response.text}")
            
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(test_zabbix())
