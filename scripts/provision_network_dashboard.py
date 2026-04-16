import requests
import json
import sys

# Configuration
ZABBIX_URL = "http://localhost:8081/api_jsonrpc.php"
ZABBIX_USER = "Admin"
ZABBIX_PASS = "zabbix"
DASHBOARD_NAME = "CNIAP Network Overview"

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
    
    # 1. Cleanup Old Dashboard
    dashboards = api_call("dashboard.get", {"filter": {"name": DASHBOARD_NAME}}, auth)
    if dashboards:
        api_call("dashboard.delete", [d['dashboardid'] for d in dashboards], auth)
        print(f"Deleted existing dashboard '{DASHBOARD_NAME}'")

    # 2. Find Host
    hosts = api_call("host.get", {"filter": {"host": ["mikrotik-core"]}, "output": ["hostid"]}, auth)
    if not hosts:
        print("Host 'mikrotik-core' not found!")
        sys.exit(1)
    hostid = hosts[0]['hostid']

    # 3. Find Items (Dynamic Search)
    items_map = {}
    
    print("Searching for items...")
    # Get all items for host
    all_items = api_call("item.get", {
        "hostids": hostid, 
        "output": ["itemid", "name", "key_"],
        "search": {"name": ""},
        "sortfield": "name"
    }, auth)

    for item in all_items:
        name_lower = item['name'].lower()
        key_lower = item['key_'].lower()
        
        # System Stats
        if "cpu load" in name_lower:
            items_map["cpu"] = item['itemid']
        if "memory usage" in name_lower: # Mikrotik specific might differ, 'used memory'
            items_map["memory"] = item['itemid']
        if "used memory" in name_lower:
             items_map["memory"] = item['itemid']
        if "uptime" in name_lower:
            items_map["uptime"] = item['itemid']
        if "temperature" in name_lower:
            items_map["temp"] = item['itemid']

        # Interfaces - match name pattern
        # WAN (ether1)
        if "ether1" in name_lower:
            if "bits received" in name_lower: items_map["wan_rx"] = item['itemid']
            if "bits sent" in name_lower: items_map["wan_tx"] = item['itemid']
        
        # VLAN 11
        if "11_gkt_wired" in name_lower:
            if "bits received" in name_lower: items_map["vlan11_rx"] = item['itemid']
            if "bits sent" in name_lower: items_map["vlan11_tx"] = item['itemid']

        # VLAN 12
        if "12_gkt_wi-fi" in name_lower:
            if "bits received" in name_lower: items_map["vlan12_rx"] = item['itemid']
            if "bits sent" in name_lower: items_map["vlan12_tx"] = item['itemid']

        # VLAN 13
        if "13_gkt_cctv" in name_lower:
            if "bits received" in name_lower: items_map["vlan13_rx"] = item['itemid']
            if "bits sent" in name_lower: items_map["vlan13_tx"] = item['itemid']

    # 4. Construct Layout
    widgets = []
    
    # --- ROW 1: SYSTEM HEALTH ---
    x_pos = 0
    # CPU
    if "cpu" in items_map:
        widgets.append({
            "type": "graph", # Graph is often better for Load than simple Gauge if history matters, but let's stick to Gauge for "Dashboard" feel? Zabbix "gauge" type is new. Let's use "item" (Single Value) for clarity as requested.
            "name": "CPU Load",
            "x": x_pos, "y": 0, "width": 4, "height": 4,
            "fields": [{"type": 0, "name": "source_type", "value": 1}, {"type": 4, "name": "itemid", "value": int(items_map["cpu"])}]
        })
        x_pos += 4
    
    # Memory
    if "memory" in items_map:
         widgets.append({
            "type": "item",
            "name": "Memory Used",
            "x": x_pos, "y": 0, "width": 4, "height": 4,
            "fields": [
                {"type": 0, "name": "source_type", "value": 1}, 
                {"type": 4, "name": "itemid", "value": int(items_map["memory"])},
                {"type": 1, "name": "description", "value": "RAM Usage"}
            ]
        })
         x_pos += 4

    # Uptime
    if "uptime" in items_map:
         widgets.append({
            "type": "item",
            "name": "System Uptime",
            "x": x_pos, "y": 0, "width": 4, "height": 4,
            "fields": [
                {"type": 0, "name": "source_type", "value": 1}, 
                {"type": 4, "name": "itemid", "value": int(items_map["uptime"])}
            ]
        })
         x_pos += 4
         
    # Temp
    if "temp" in items_map:
         widgets.append({
            "type": "item",
            "name": "Temperature",
            "x": x_pos, "y": 0, "width": 4, "height": 4,
            "fields": [
                {"type": 0, "name": "source_type", "value": 1}, 
                {"type": 4, "name": "itemid", "value": int(items_map["temp"])}
            ]
        })
         x_pos += 4

    # --- ROW 2: WAN BIG NUMBERS ---
    # WAN Download
    if "wan_rx" in items_map:
        widgets.append({
            "type": "item",
            "name": "WAN Download (ISP)",
            "x": 0, "y": 4, "width": 6, "height": 4,
            "fields": [
                {"type": 4, "name": "itemid", "value": int(items_map["wan_rx"])},
                {"type": 1, "name": "description", "value": "Current Download Speed"},
                {"type": 0, "name": "show", "value": 2} # 1=Desc, 2=Value, 3=Time, 4=ChangeIndicator. We want Value.
            ]
        })
    # WAN Upload
    if "wan_tx" in items_map:
        widgets.append({
            "type": "item",
            "name": "WAN Upload (ISP)",
            "x": 6, "y": 4, "width": 6, "height": 4,
            "fields": [
                {"type": 4, "name": "itemid", "value": int(items_map["wan_tx"])},
                 {"type": 1, "name": "description", "value": "Current Upload Speed"}
            ]
        })
        
    # WAN Graph
    if "wan_rx" and "wan_tx" in items_map:
         widgets.append({
            "type": "graph",
            "name": "WAN Traffic History",
            "x": 12, "y": 4, "width": 12, "height": 4,
            "fields": [
                {"type": 0, "name": "source_type", "value": 1}, 
                {"type": 4, "name": "itemid", "value": int(items_map["wan_rx"])},
                 # Note: Simple graph widget only takes 1 item usually. SVG Graph is better for multi-item but harder to config.
                 # Let's stick to RX for simple graph or try to add TX if possible (standard graph widget usually 1 item via API simple param, but let's check).
                 # Standard 'graph' widget is single item context usually in simple mode.
            ]
        })

    # --- ROW 3: VLAN BIG NUMBERS ---
    y_pos = 8
    
    # VLAN 11
    if "vlan11_rx" in items_map:
        widgets.append({
            "type": "item",
            "name": "Wired Download",
            "x": 0, "y": y_pos, "width": 4, "height": 4,
            "fields": [{"type": 4, "name": "itemid", "value": int(items_map["vlan11_rx"])}]
        })
    if "vlan11_tx" in items_map:
        widgets.append({
            "type": "item",
            "name": "Wired Upload",
            "x": 4, "y": y_pos, "width": 4, "height": 4,
            "fields": [{"type": 4, "name": "itemid", "value": int(items_map["vlan11_tx"])}]
        })

    # VLAN 12
    if "vlan12_rx" in items_map:
        widgets.append({
            "type": "item",
            "name": "Wi-Fi Download",
            "x": 8, "y": y_pos, "width": 4, "height": 4,
            "fields": [{"type": 4, "name": "itemid", "value": int(items_map["vlan12_rx"])}]
        })
    if "vlan12_tx" in items_map:
        widgets.append({
            "type": "item",
            "name": "Wi-Fi Upload",
            "x": 12, "y": y_pos, "width": 4, "height": 4,
            "fields": [{"type": 4, "name": "itemid", "value": int(items_map["vlan12_tx"])}]
        })

    # VLAN 13
    if "vlan13_rx" in items_map:
        widgets.append({
            "type": "item",
            "name": "CCTV Download",
            "x": 16, "y": y_pos, "width": 4, "height": 4,
            "fields": [{"type": 4, "name": "itemid", "value": int(items_map["vlan13_rx"])}]
        })
    if "vlan13_tx" in items_map:
        widgets.append({
            "type": "item",
            "name": "CCTV Upload",
            "x": 20, "y": y_pos, "width": 4, "height": 4,
            "fields": [{"type": 4, "name": "itemid", "value": int(items_map["vlan13_tx"])}]
        })

    # --- ROW 4: TOP HOSTS (Cover Everything) ---
    # Top Hosts widget to show top traffic interfaces
    widgets.append({
        "type": "tophosts",
        "name": "Top Interfaces by Traffic",
        "x": 0, "y": 12, "width": 12, "height": 8,
        "fields": [
            # 1. Host group/Host - Type 3 (Host ID) expects a single ID per field entry usually, or standard array handling?
            # Let's try passing the single hostid directly.
            {"type": 3, "name": "hostids", "value": int(hostid)}, 
            
            # 2. Columns - we want "Bits received"
            # {"type": 1, "name": "columns.0.name", "value": "Download"}, # Removed to simplify
            {"type": 1, "name": "columns.0.item", "value": "Bits received"}, 
            {"type": 0, "name": "columns.0.data", "value": 1}, # 1=Item Value
            
            # {"type": 1, "name": "columns.1.name", "value": "Upload"}, # Removed to simplify
            {"type": 1, "name": "columns.1.item", "value": "Bits sent"}, 
            {"type": 0, "name": "columns.1.data", "value": 1},

            # 3. Order
            {"type": 0, "name": "column", "value": 0}, # Sort by column 0
            {"type": 0, "name": "order", "value": 3}, # 3=Top N
        ]
    })
    
    # Graphs ROW
    if "vlan12_rx" in items_map:
         widgets.append({
            "type": "graph",
            "name": "Wi-Fi Traffic History",
            "x": 12, "y": 12, "width": 12, "height": 4,
            "fields": [{"type": 0, "name": "source_type", "value": 1}, {"type": 4, "name": "itemid", "value": int(items_map["vlan12_rx"])}]
        })


    # 5. Create Dashboard
    dashboard_params = {
        "name": DASHBOARD_NAME,
        "userid": "1",
        "display_period": 30,
        "auto_start": 1,
        "pages": [{"name": "Network View", "widgets": widgets}]
    }

    res = api_call("dashboard.create", dashboard_params, auth)
    if res:
        print(f"Dashboard Created: {res['dashboardids']}")
    else:
        print("Failed to create dashboard.")

if __name__ == "__main__":
    main()
