import httpx
import sys

try:
    resp = httpx.post("http://localhost:8000/api/v1/auth/login", data={"username": "admin@cniap.local", "password": "SuperAdminPassword123!"})
    token = resp.json()["access_token"]
    
    resp2 = httpx.get("http://localhost:8000/api/v1/radius/users", headers={"Authorization": f"Bearer {token}"})
    print(resp2.text)
except Exception as e:
    print(e)
    sys.exit(1)
