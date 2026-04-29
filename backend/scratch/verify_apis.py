import asyncio
import httpx
import sys

BASE_URL = "http://localhost:8000"

async def login(client):
    print(f"Logging in as admin@example.com...")
    resp = await client.post("/api/v1/login/access-token", json={
        "username": "admin@example.com",
        "password": "DevAdmin@Cniap2025!"
    })
    if resp.status_code == 200:
        envelope = resp.json()
        data = envelope.get("data")
        if data and "access_token" in data:
            token = data["access_token"]
            client.headers.update({"Authorization": f"Bearer {token}"})
            print("[OK] Login successful")
            return True
        else:
            print(f"[FAIL] Login successful but no access_token found in data")
            print(f"       Body: {envelope}")
            return False
    else:
        print(f"[FAIL] Login failed: {resp.status_code}")
        print(f"       Body: {resp.text}")
        return False

async def test_endpoint(client, method, path, name):
    try:
        if method == "GET":
            resp = await client.get(path)
        elif method == "POST":
            resp = await client.post(path, json={})
        
        status = resp.status_code
        if status in [200, 201]:
             print(f"[OK] {name}: {status}")
             return resp.json()
        else:
             print(f"[FAIL] {name}: {status}")
             print(f"     Body: {resp.text[:200]}")
             return None
    except Exception as e:
        print(f"[ERROR] {name}: {str(e)}")
        return None

async def verify():
    async with httpx.AsyncClient(base_url=BASE_URL, timeout=10.0) as client:
        print("--- Verifying Backend APIs ---")
        
        if not await login(client):
            return

        # RADIUS APIs
        await test_endpoint(client, "GET", "/api/v1/radius/users", "Radius Users List")
        await test_endpoint(client, "GET", "/api/v1/radius/profiles", "Radius Profiles List")
        await test_endpoint(client, "GET", "/api/v1/radius/stats", "Radius Stats")
        await test_endpoint(client, "GET", "/api/v1/radius/sessions/active", "Active Sessions")
        
        # Hotspot APIs
        await test_endpoint(client, "GET", "/api/v1/hotspot/stats", "Hotspot Stats")
        await test_endpoint(client, "GET", "/api/v1/hotspot/vouchers", "Voucher List")
        await test_endpoint(client, "GET", "/api/v1/hotspot/mac-bindings", "MAC Bindings List")
        await test_endpoint(client, "GET", "/api/v1/hotspot/portal/config", "Portal Config")

if __name__ == "__main__":
    asyncio.run(verify())
