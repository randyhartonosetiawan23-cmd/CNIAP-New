#!/usr/bin/env python3
"""
Zabbix Configuration Analysis Script
Analyzes current state and identifies optimization opportunities.
"""
import json
import urllib.request
import urllib.error

ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = "cniap_system"
ZABBIX_PASSWORD = "CniapSystem2026!"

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
    print("="*60)
    print("ZABBIX CONFIGURATION ANALYSIS")
    print("="*60)
    
    # Authenticate
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    
    # 1. Hosts
    print("\n[1] HOSTS STATUS")
    hosts = post_request("host.get", {
        "output": ["hostid", "host", "name", "status", "available"],
        "selectInterfaces": ["ip", "type", "available"],
        "selectGroups": ["name"]
    }, auth)
    print(f"Total Hosts: {len(hosts)}")
    for h in hosts:
        status = "Enabled" if h.get('status') == '0' else "Disabled"
        avail = {1: "Available", 2: "Unavailable", 0: "Unknown"}.get(int(h.get('available', 0)), "Unknown")
        print(f"  - {h['name']} ({h['host']}): {status}, {avail}")
        if h.get('groups'):
            print(f"    Groups: {', '.join([g['name'] for g in h['groups']])}")
    
    # 2. Templates
    print("\n[2] TEMPLATES IN USE")
    templates_in_use = post_request("template.get", {
        "output": ["templateid", "name"],
        "selectHosts": ["hostid", "name"]
    }, auth)
    active_templates = [t for t in templates_in_use if t.get('hosts')]
    print(f"Active Templates: {len(active_templates)}")
    for t in active_templates:
        print(f"  - {t['name']} (used by {len(t['hosts'])} hosts)")
    
    # 3. Triggers
    print("\n[3] TRIGGERS & PROBLEMS")
    triggers = post_request("trigger.get", {
        "output": ["triggerid", "description", "priority", "value"],
        "filter": {"value": 1},  # Only active problems
        "selectHosts": ["name"]
    }, auth)
    print(f"Active Problems: {len(triggers)}")
    severity_map = {0: "Not classified", 1: "Information", 2: "Warning", 3: "Average", 4: "High", 5: "Disaster"}
    severity_count = {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
    for t in triggers:
        sev = int(t.get('priority', 0))
        severity_count[sev] += 1
        host_names = ', '.join([h['name'] for h in t.get('hosts', [])])
        print(f"  - [{severity_map[sev]}] {t['description']} on {host_names}")
    
    print("\n[4] PROBLEMS BY SEVERITY")
    for sev_num, sev_name in severity_map.items():
        print(f"  {severity_count[sev_num]} {sev_name}")
    
    # 4. Items
    print("\n[5] MONITORED ITEMS")
    items = post_request("item.get", {
        "output": ["itemid", "name", "key_", "status"],
        "filter": {"status": 0},  # Only enabled
        "countOutput": True
    }, auth)
    print(f"Total Active Items: {items}")
    
    # 5. Actions
    print("\n[6] CONFIGURED ACTIONS")
    actions = post_request("action.get", {
        "output": ["actionid", "name", "status"]
    }, auth)
    print(f"Total Actions: {len(actions)}")
    for a in actions:
        status = "Enabled" if a.get('status') == '0' else "Disabled"
        print(f"  - {a['name']}: {status}")

if __name__ == "__main__":
    main()
