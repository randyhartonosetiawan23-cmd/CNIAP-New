import requests
import sys

URL = "http://localhost:8000/api/v1/auth/login"
HEALTH_URL = "http://localhost:8000/health"
USER = "admin_core"
PASS = "DevAdmin@Cniap2025!"

def verify():
    print(f"--- API VERIFICATION SCRIPT ---")
    
    # 1. Health
    print(f"[1/2] Checking Health at {HEALTH_URL}...")
    try:
        r = requests.get(HEALTH_URL, timeout=30)
        print(f"      Status: {r.status_code}")
        if r.status_code != 200:
            print(f"      ❌ Failed: {r.text}")
            return False
        print("      ✅ Healthy")
    except Exception as e:
        print(f"      ❌ Connection Error: {e}")
        return False
    
    # 2. Login
    payload = {
        "username": USER,
        "password": PASS
    }
    
    print(f"[2/2] Attempting login to {URL}...")
    print(f"      User: {USER}")
    
    try:
        r = requests.post(URL, json=payload, timeout=10)
        print(f"      Status: {r.status_code}")
        
        if r.status_code == 200:
            data = r.json()
            token = data.get("access_token")
            if token:
                print(f"      ✅ SUCCESS! Access Token: {token[:15]}...")
                return True
            else:
                print(f"      ⚠️  SUCCESS but no token found in response: {data.keys()}")
                return False
        else:
            print(f"      ❌ FAILED! Response: {r.text}")
            return False
            
    except Exception as e:
        print(f"      ❌ Login Connection Error: {e}")
        return False

if __name__ == "__main__":
    if verify():
        print("\n✅ API Verification Passed")
        sys.exit(0)
    else:
        print("\n❌ API Verification Failed")
        sys.exit(1)
