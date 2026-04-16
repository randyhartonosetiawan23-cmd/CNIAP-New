
import asyncio
import json
import urllib.request
import urllib.error
import sys

# Configuration
ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = "cniap_system"
ZABBIX_PASSWORD = "CniapSystem2026!"

MIKROTIK_IP = "10.200.0.1"
MIKROTIK_NAME = "mikrotik-core"
SNMP_COMMUNITY = "cniap-public"  # From Mikrotik configuration
HOST_GROUP_NAME = "Network Devices"
TEMPLATE_NAME = "Mikrotik by SNMP"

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
    print("Authenticating...")
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    print(f"Authenticated. Token: {auth[:5]}...")

    # 1. Get/Create Host Group
    print(f"Checking for Host Group: {HOST_GROUP_NAME}...")
    groups = post_request("hostgroup.get", {"filter": {"name": [HOST_GROUP_NAME]}, "output": ["groupid"]}, auth)
    if groups:
        group_id = groups[0]['groupid']
        print(f"Found Host Group ID: {group_id}")
    else:
        print("Creating Host Group...")
        result = post_request("hostgroup.create", {"name": HOST_GROUP_NAME}, auth)
        group_id = result['groupids'][0]
        print(f"Created Host Group ID: {group_id}")

    # 2. Get Template ID
    print(f"Finding Template: {TEMPLATE_NAME}...")
    templates = post_request("template.get", {"filter": {"name": [TEMPLATE_NAME]}, "output": ["templateid"]}, auth)
    if not templates:
        print(f"Error: Template '{TEMPLATE_NAME}' not found!")
        sys.exit(1)
    template_id = templates[0]['templateid']
    print(f"Found Template ID: {template_id}")

    # 3. Check if Host exists
    print(f"Checking if host '{MIKROTIK_NAME}' exists...")
    hosts = post_request("host.get", {"filter": {"host": [MIKROTIK_NAME]}, "output": ["hostid"]}, auth)
    
    if hosts:
        print(f"Host '{MIKROTIK_NAME}' already exists (ID: {hosts[0]['hostid']}). Updating...")
        # Optional: Update logic if needed, for now just skip
        print("Skipping creation.")
    else:
        print(f"Creating host '{MIKROTIK_NAME}'...")
        host_params = {
            "host": MIKROTIK_NAME,
            "interfaces": [
                {
                    "type": 2, # SNMP
                    "main": 1,
                    "useip": 1,
                    "ip": MIKROTIK_IP,
                    "dns": "",
                    "port": "161",
                    "details": {
                        "version": 2,
                        "community": SNMP_COMMUNITY
                    }
                }
            ],
            "groups": [{"groupid": group_id}],
            "templates": [{"templateid": template_id}],
            "inventory_mode": 1 # Automatic
        }
        
        result = post_request("host.create", host_params, auth)
        print(f"Host created successfully! ID: {result['hostids'][0]}")

if __name__ == "__main__":
    main()
