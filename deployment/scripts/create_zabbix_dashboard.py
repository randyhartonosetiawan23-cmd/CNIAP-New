#!/usr/bin/env python3
"""
Create Comprehensive Zabbix Dashboard
Professional NOC-style dashboard with problems, graphs, and status overview
"""
import json
import urllib.request

ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = os.environ.get("ZABBIX_USER", "")
ZABBIX_PASSWORD = os.environ.get("ZABBIX_PASSWORD", "")

def post_request(method, params=None, auth=None):
    payload = {"jsonrpc": "2.0", "method": method, "params": params or {}, "id": 1}
    headers = {'Content-Type': 'application/json'}
    if auth:
        headers['Authorization'] = f"Bearer {auth}"
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(ZABBIX_URL, data=data, headers=headers)
    
    with urllib.request.urlopen(req) as response:
        json_resp = json.loads(response.read())
        if "error" in json_resp:
            raise Exception(f"Zabbix Error: {json_resp['error']}")
        return json_resp.get("result")

def main():
    if not ZABBIX_USER or not ZABBIX_PASSWORD:
        print("ERROR: ZABBIX_USER and ZABBIX_PASSWORD environment variables are required.")
        raise SystemExit(1)

    print("="*70)
    print("CREATE ZABBIX NOC DASHBOARD")
    print("="*70)
    
    # Authenticate
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    print("\n✓ Authenticated")
    
    # Get Mikrotik host ID for graphs
    print("\n[1] Getting Mikrotik host...")
    hosts = post_request("host.get", {
        "filter": {"host": ["mikrotik-core"]},
        "output": ["hostid", "name"]
    }, auth)
    
    if not hosts:
        print("✗ Mikrotik host not found!")
        return
    
    mikrotik_hostid = hosts[0]['hostid']
    print(f"✓ Found: {hosts[0]['name']} (ID: {mikrotik_hostid})")
    
    # Get Zabbix server host ID
    zabbix_hosts = post_request("host.get", {
        "filter": {"host": ["Zabbix server"]},
        "output": ["hostid"]
    }, auth)
    zabbix_hostid = zabbix_hosts[0]['hostid'] if zabbix_hosts else None
    
    # Delete existing dashboard if exists
    print("\n[2] Checking for existing dashboard...")
    existing = post_request("dashboard.get", {
        "filter": {"name": ["CNIAP Network Operations Center"]},
        "output": ["dashboardid"]
    }, auth)
    
    if existing:
        print(f"Found existing dashboard, deleting...")
        post_request("dashboard.delete", [existing[0]['dashboardid']], auth)
        print("✓ Deleted")
    
    # Create dashboard
    print("\n[3] Creating NOC Dashboard...")
    
    dashboard_params = {
        "name": "CNIAP Network Operations Center",
        "display_period": 30,
        "auto_start": 1,
        "pages": [{
            "name": "Overview",
            "display_period": 0,
            "widgets": [
                {
                    "type": "problems",
                    "name": "Problems by Severity",
                    "x": 0, "y": 0, "width": 24, "height": 5,
                    "fields": [
                        {"type": 0, "name": "show_tags", "value": 3},
                        {"type": 0, "name": "show_timeline", "value": 1}
                    ]
                },
                {
                    "type": "systeminfo",
                    "name": "Zabbix Server Status",
                    "x": 0, "y": 5, "width": 8, "height": 4,
                    "fields": [
                        {"type": 0, "name": "info_type", "value": 0}
                    ]
                },
                {
                    "type": "hostavail",
                    "name": "Host Availability",
                    "x": 8, "y": 5, "width": 8, "height": 4,
                    "fields": []
                },
                {
                    "type": "problemsbysv",
                    "name": "Problems by Severity Graph",
                    "x": 16, "y": 5, "width": 8, "height": 4,
                    "fields": []
                },
                {
                    "type": "item",
                    "name": "Mikrotik CPU Usage",
                    "x": 0, "y": 9, "width": 6, "height": 4,
                    "fields": [
                        {"type": 0, "name": "show", "value": 2},
                        {"type": 1, "name": "desc_h_pos", "value": "0"}
                    ]
                },
                {
                    "type": "item",
                    "name": "Mikrotik Memory Usage",
                    "x": 6, "y": 9, "width": 6, "height": 4,
                    "fields": [
                        {"type": 0, "name": "show", "value": 2}
                    ]
                },
                {
                    "type": "item",
                    "name": "Network Traffic",
                    "x": 12, "y": 9, "width": 12, "height": 4,
                    "fields": [
                        {"type": 0, "name": "show", "value": 2}
                    ]
                },
                {
                    "type": "tophosts",
                    "name": "Top Hosts by CPU",
                    "x": 0, "y": 13, "width": 12, "height": 5,
                    "fields": [
                        {"type": 1, "name": "columns.name.0", "value": "CPU"},
                        {"type": 0, "name": "columns.data.0", "value": 2},
                        {"type": 0, "name": "column", "value": 0}
                    ]
                },
                {
                    "type": "tophosts",
                    "name": "Top Hosts by Memory",
                    "x": 12, "y": 13, "width": 12, "height": 5,
                    "fields": [
                        {"type": 1, "name": "columns.name.0", "value": "Memory"},
                        {"type": 0, "name": "columns.data.0", "value": 2}
                    ]
                }
            ]
        }]
    }
    
    result = post_request("dashboard.create", dashboard_params, auth)
    dashboard_id = result['dashboardids'][0]
    print(f"✓ Dashboard created! ID: {dashboard_id}")
    
    print("\n" + "="*70)
    print("✓ DASHBOARD CREATED SUCCESSFULLY!")
    print("="*70)
    print("\nAccess the dashboard:")
    print("1. Login to Zabbix: http://acc.politala.ac.id/infra/zabbix")
    print("2. Go to: Monitoring → Dashboards")
    print("3. Select: 'CNIAP Network Operations Center'")
    print("\nFeatures:")
    print("- Auto-refresh every 30 seconds")
    print("- Problems by severity with timeline")
    print("- System status overview")
    print("- Host availability monitoring")
    print("- Top hosts by CPU and Memory")
    print("\nNote: Some widgets may need manual configuration in UI for specific items.")

if __name__ == "__main__":
    main()
