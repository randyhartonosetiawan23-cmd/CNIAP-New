import requests
import json
import sys

# Configuration
ZABBIX_URL = "http://localhost:8081/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASS = "zabbix"
DASHBOARD_NAME = "CNIAP NOC Dashboard"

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
    print("Authenticating...")
    auth = api_call("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASS})
    if not auth:
        print("Login failed.")
        sys.exit(1)
    print(f"Authenticated. Token: {auth[:5]}...")

    # 1. Start Fresh: Delete existing dashboard
    print(f"Checking for existing dashboard '{DASHBOARD_NAME}'...")
    dashboards = api_call("dashboard.get", {"filter": {"name": DASHBOARD_NAME}}, auth)
    if dashboards:
        dash_ids = [d['dashboardid'] for d in dashboards]
        print(f"Found existing dashboard(s): {dash_ids}. Deleting...")
        api_call("dashboard.delete", dash_ids, auth)
    
    # 2. Get Host ID for mikrotik-core
    print("Finding 'mikrotik-core' host...")
    hosts = api_call("host.get", {"filter": {"host": ["mikrotik-core"]}, "output": ["hostid", "name"]}, auth)
    
    mikrotik_hostid = None
    if hosts:
        mikrotik_hostid = hosts[0]['hostid']
        print(f"Found Host: {hosts[0]['name']} (ID: {mikrotik_hostid})")
    else:
        print("Host 'mikrotik-core' not found. Will skip specific item widgets.")

    # 3. Find Items for Widgets
    traffic_item_id = None
    cpu_item_id = None

    if mikrotik_hostid:
        # Search for Traffic Item (ether1)
        # Try generic search first
        print("Searching for traffic items...")
        items = api_call("item.get", {
            "hostids": mikrotik_hostid,
            "search": {"name": "ether1"}, 
            "output": ["itemid", "name", "key_"],
            "sortfield": "name"
        }, auth)
        
        # Look for "Bits sent" or similar
        for item in items:
            if "bits received" in item['name'].lower() or "inoctets" in item['key_'].lower():
                traffic_item_id = item['itemid']
                print(f"Selected Traffic Item: {item['name']} (ID: {traffic_item_id})")
                break
        
        if not traffic_item_id and items:
             # Fallback to first found
             traffic_item_id = items[0]['itemid']
             print(f"Fallback Traffic Item: {items[0]['name']} (ID: {traffic_item_id})")

        # Search for CPU Item
        print("Searching for CPU items...")
        items = api_call("item.get", {
            "hostids": mikrotik_hostid,
            "search": {"name": "cpu"}, 
            "output": ["itemid", "name", "key_"],
            "sortfield": "name"
        }, auth)
        
        for item in items:
            if "load" in item['name'].lower():
                cpu_item_id = item['itemid']
                print(f"Selected CPU Item: {item['name']} (ID: {cpu_item_id})")
                break
        if not cpu_item_id and items:
             cpu_item_id = items[0]['itemid']
             print(f"Fallback CPU Item: {items[0]['name']} (ID: {cpu_item_id})")

    # 4. Construct Widgets
    widgets = []

    # Widget 1: Problems (Type: problems)
    widgets.append({
        "type": "problems",
        "name": "Active Issues",
        "x": 0, "y": 0, "width": 12, "height": 6,
        "view_mode": 0,
        "fields": [
             {"type": 0, "name": "show_timeline", "value": 1} # 1 = Show
        ]
    })

    # Widget 2: Host Availability (Type: hostavail)
    widgets.append({
        "type": "hostavail",
        "name": "Infrastructure Status",
        "x": 12, "y": 0, "width": 12, "height": 6,
        "view_mode": 0,
        "fields": [
            {"type": 0, "name": "layout", "value": 1} # 1 = Horizontal
        ]
    })

    # Widget 3: Traffic Graph (Type: graph OR svggraph)
    # Using 'svggraph' (modern) requires datasets. 'graph' (classic) uses resourceid.
    # Let's use 'graph' (Simple graph) if we have an item.
    if traffic_item_id:
        widgets.append({
            "type": "graph",  # Simple graph for single item
            "name": "Mikrotik Core Traffic (Ether1)",
            "x": 0, "y": 6, "width": 24, "height": 8,
            "view_mode": 0,
            "fields": [
                {"type": 0, "name": "source_type", "value": 1}, # 1 = Item
                {"type": 4, "name": "itemid", "value": int(traffic_item_id)} 
            ]
        })
    else:
         # Generic graph or placeholder if no item
        widgets.append({
            "type": "clock", # Placeholder
            "name": "Traffic (Item Not Found)",
            "x": 0, "y": 6, "width": 24, "height": 8,
        })

    # Widget 4: CPU Graph
    if cpu_item_id:
        widgets.append({
            "type": "graph",
            "name": "Mikrotik CPU Load",
            "x": 0, "y": 14, "width": 12, "height": 6,
            "view_mode": 0,
            "fields": [
                {"type": 0, "name": "source_type", "value": 1},
                {"type": 4, "name": "itemid", "value": int(cpu_item_id)}
            ]
        })

    # Widget 5: System Info
    widgets.append({
        "type": "systeminfo",
        "name": "Zabbix Health",
        "x": 12, "y": 14, "width": 12, "height": 6,
        "view_mode": 0,
    })

    # 5. Create Dashboard
    print("Creating Dashboard...")
    dashboard_params = {
        "name": DASHBOARD_NAME,
        "userid": "1", # Admin
        "display_period": 30,
        "auto_start": 1,
        "pages": [
            {
                "name": "Main",
                "widgets": widgets
            }
        ]
    }
    
    result = api_call("dashboard.create", dashboard_params, auth)
    
    if result:
        print(f"Dashboard created successfully! IDs: {result['dashboardids']}")
    else:
        print("Failed to create dashboard.")

if __name__ == "__main__":
    main()
