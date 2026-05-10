import os
import requests
import json

# Fetch Zabbix credentials from env or use defaults
ZABBIX_URL = os.getenv("ZABBIX_URL", "http://zabbix-web:8080/api_jsonrpc.php")
ZABBIX_USER = os.getenv("ZABBIX_USER", "Admin")
ZABBIX_PASS = os.getenv("ZABBIX_PASSWORD", "zabbix")

def call_zabbix(method, params, auth=None):
    payload = {
        "jsonrpc": "2.0",
        "method": method,
        "params": params,
        "id": 1
    }
    headers = {"Content-Type": "application/json-rpc"}
    if auth:
        headers["Authorization"] = f"Bearer {auth}"
    
    response = requests.post(ZABBIX_URL, json=payload, headers=headers)
    return response.json()

def main():
    print(f"Connecting to Zabbix at {ZABBIX_URL}...")
    try:
        # 1. Login
        login_resp = call_zabbix("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASS})
        if "error" in login_resp:
            print(f"Login failed: {login_resp['error']}")
            return
        
        auth_token = login_resp["result"]
        print("Login successful.")

        # 2. Search for host by IP
        ip_to_check = "20.10.10.26"
        host_resp = call_zabbix("host.get", {
            "output": ["hostid", "name", "host", "error"],
            "selectInterfaces": ["ip"],
            "selectInventory": ["os", "hardware", "macaddress_a", "model", "vendor"],
            "filter": {"ip": [ip_to_check]}
        }, auth=auth_token)

        if "error" in host_resp:
            print(f"Search failed: {host_resp['error']}")
            return

        hosts = host_resp.get("result", [])
        if not hosts:
            print(f"No host found with IP {ip_to_check} in Zabbix.")
            return

        print(f"Found {len(hosts)} host(s) for IP {ip_to_check}:")
        for h in hosts:
            print(json.dumps(h, indent=2))

    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
