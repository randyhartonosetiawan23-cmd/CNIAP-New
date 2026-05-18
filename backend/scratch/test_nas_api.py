# [2026-05-18] engineer@sistem.id
# CHANGE  : Create test_nas_api.py diagnostic script
# REASON  : Test end-to-end API integration and response formatting
# IMPACT  : Diagnostic verification
# REF     : none

import asyncio
import httpx

async def main():
    client = httpx.AsyncClient(verify=False)
    
    # 1. Login
    print("Logging in to backend...")
    login_url = "http://127.0.0.1:8000/api/v1/login/access-token"
    login_data = {
        "username": "admin_core",
        "password": "DevAdmin@Cniap2025!"
    }
    
    try:
        response = await client.post(login_url, json=login_data)
        if response.status_code != 200:
            print(f"Login failed: {response.status_code} {response.text}")
            await client.aclose()
            return
            
        resp_json = response.json()
        print(f"Login Response: {resp_json}")
        token = resp_json["data"]["access_token"]
        print("Login successful. Access token obtained.")
        
        # 2. Get NAS list
        headers = {"Authorization": f"Bearer {token}"}
        nas_url = "http://127.0.0.1:8000/api/v1/radius/nas"
        print(f"Fetching NAS telemetry from {nas_url}...")
        response = await client.get(nas_url, headers=headers)
        
        if response.status_code != 200:
            print(f"Failed to fetch NAS list: {response.status_code} {response.text}")
            await client.aclose()
            return
            
        nas_resp = response.json()
        print(f"NAS Response: {nas_resp}")
        nas_list = nas_resp["data"]
        print(f"\nFound {len(nas_list)} NAS devices:")
        for nas in nas_list:
            print(f"NAS Name: {nas.get('nasname')} (ID: {nas.get('id')})")
            print(f"  Status: {nas.get('is_online')}")
            print(f"  Uptime Seconds: {nas.get('uptime_seconds')}")
            print(f"  CPU Percent: {nas.get('cpu_percent')}%")
            print(f"  Memory Percent: {nas.get('memory_percent')}%")
            print(f"  Latency MS: {nas.get('latency_ms')} ms")
            print(f"  Active Sessions: {nas.get('active_sessions')}")
            
    except Exception as e:
        print(f"Error during API call: {e}")
    finally:
        await client.aclose()

if __name__ == "__main__":
    asyncio.run(main())
