
import asyncio
import json
import urllib.request
import urllib.error
import sys

# Configuration from updated env
ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = "cniap_system"
ZABBIX_PASSWORD = "CniapSystem2026!"

def post_request(method, params=None, auth=None):
    payload = {
        "jsonrpc": "2.0",
        "method": method,
        "params": params or {},
        "id": 1,
    }
    
    headers = {'Content-Type': 'application/json'}
    if auth:
        headers['Authorization'] = f"Bearer {auth}"
        
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(ZABBIX_URL, data=data, headers=headers)
    
    try:
        with urllib.request.urlopen(req) as response:
            resp_data = response.read()
            json_resp = json.loads(resp_data)
            if "error" in json_resp:
                raise Exception(f"Zabbix Error: {json_resp['error']}")
            return json_resp.get("result")
    except urllib.error.URLError as e:
        print(f"Connection error: {e}")
        raise

def main():
    print(f"Verifying access for user: {ZABBIX_USER}...")
    try:
        auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
        print(f"SUCCESS: Authenticated. Token: {auth[:10]}...")
        
        # Verify permissions (can see hosts?)
        print("Checking permissions (host.get)...")
        hosts = post_request("host.get", {"output": ["hostid", "name"], "limit": 5}, auth)
        print(f"SUCCESS: Retrieved {len(hosts)} hosts.")
        for h in hosts:
            print(f" - {h['name']}")
            
    except Exception as e:
        print(f"FAILURE: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
