import httpx
import sys

try:
    resp = httpx.post("http://localhost:8000/api/v1/auth/login", json={"email": "admin@cniap.local", "password": "SuperAdminPassword123!"})
    resp.raise_for_status()
    token = resp.json()["data"]["access_token"]
    
    resp2 = httpx.get("http://localhost:8000/api/v1/radius/users", headers={"Authorization": f"Bearer {token}"})
    print("STATUS:", resp2.status_code)
    print("BODY:", resp2.text)
except Exception as e:
    print("ERROR:", e)
    if hasattr(e, 'response'):
        print(e.response.text)
    sys.exit(1)
