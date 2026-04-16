import requests
import json
import sys

# Configuration
ZABBIX_URL = "http://localhost:8081/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASS = "zabbix"

HOST_NAME = "cniap-staging-docker"
VISIBLE_NAME = "CNIAP Staging (Docker)"
AGENT_DNS = "zabbix-agent-staging"
AGENT_PORT = "10050"
GROUP_NAME = "Staging Environment"

def api_call(method, params, auth=None):
    headers = {'Content-Type': 'application/json-rpc'}
    payload = {
        'jsonrpc': '2.0',
        'method': method,
        'params': params,
        'id': 1
    }
    if auth:
        headers['Authorization'] = f"Bearer {auth}"
        
    try:
        response = requests.post(ZABBIX_URL, data=json.dumps(payload), headers=headers)
        response.raise_for_status()
        result = response.json()
        if 'error' in result:
            print(f"API Error ({method}): {result['error']}")
            return None
        return result.get('result')
    except Exception as e:
        print(f"Request Failed: {e}")
        return None

def main():
    print(f"Provisioning Zabbix Host: {HOST_NAME}")
    
    # 1. Authenticate
    print("Authenticating...")
    auth = api_call("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASS})
    if not auth:
        print("Login failed.")
        sys.exit(1)
    print(f"Authenticated. Token: {auth[:5]}...")

    # 2. Get or Create Host Group
    print(f"Checking Host Group: {GROUP_NAME}")
    groups = api_call("hostgroup.get", {"filter": {"name": [GROUP_NAME]}}, auth)
    if groups:
        group_id = groups[0]['groupid']
        print(f"Found Group ID: {group_id}")
    else:
        print("Creating Group...")
        res = api_call("hostgroup.create", {"name": GROUP_NAME}, auth)
        if res:
            group_id = res['groupids'][0]
            print(f"Created Group ID: {group_id}")
        else:
            print("Failed to create group.")
            sys.exit(1)

    # 3. Get Template IDs
    templates_to_link = ["Docker by Zabbix agent 2", "Linux by Zabbix agent"]
    template_ids = []
    
    for tmpl_name in templates_to_link:
        print(f"Finding Template: {tmpl_name}")
        tmpls = api_call("template.get", {"filter": {"host": [tmpl_name]}}, auth)
        if tmpls:
            template_ids.append({"templateid": tmpls[0]['templateid']})
            print(f"Found {tmpl_name} ID: {tmpls[0]['templateid']}")
        else:
            print(f"Template '{tmpl_name}' not found!")

    if not template_ids:
        print("No templates found. Aborting.")
        sys.exit(1)

    # 4. Check if Host Exists
    print(f"Checking for existing host: {HOST_NAME}")
    hosts = api_call("host.get", {"filter": {"host": [HOST_NAME]}}, auth)
    
    if hosts:
        print(f"Host exists (ID: {hosts[0]['hostid']}). Updating...")
        # Update logic if needed, or just skip
        # For now, let's update templates and interface
        host_id = hosts[0]['hostid']
        params = {
            "hostid": host_id,
            "templates": template_ids
        }
        api_call("host.update", params, auth)
        print("Host updated.")
    else:
        print("Creating Host...")
        params = {
            "host": HOST_NAME,
            "name": VISIBLE_NAME,
            "interfaces": [
                {
                    "type": 1, # Agent
                    "main": 1,
                    "useip": 0, # Use DNS
                    "ip": "",
                    "dns": AGENT_DNS,
                    "port": AGENT_PORT
                }
            ],
            "groups": [{"groupid": group_id}],
            "templates": template_ids,
            "inventory_mode": 1 # Automatic
        }
        res = api_call("host.create", params, auth)
        if res:
            print(f"Host Created! ID: {res['hostids']}")
        else:
            print("Failed to create host.")

if __name__ == "__main__":
    main()
