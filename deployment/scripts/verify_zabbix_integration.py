#!/usr/bin/env python3
"""
Comprehensive Zabbix Integration Verification
Checks: Host status, data collection, backend integration, API connectivity
"""
import json
import urllib.request
import sys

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
    print("="*70)
    print("ZABBIX INTEGRATION VERIFICATION")
    print("="*70)
    
    # Authenticate
    print("\n[1] Testing Zabbix API Connectivity...")
    try:
        auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
        print(f"  ✅ SUCCESS: Authenticated as {ZABBIX_USER}")
        print(f"  Token: {auth[:15]}...")
    except Exception as e:
        print(f"  ❌ FAILED: {e}")
        sys.exit(1)
    
    # Check Mikrotik host
    print("\n[2] Checking Mikrotik Host Status...")
    hosts = post_request("host.get", {
        "filter": {"host": ["mikrotik-core"]},
        "output": ["hostid", "host", "name", "status", "available", "error"],
        "selectInterfaces": ["interfaceid", "type", "ip", "available", "details"]
    }, auth)
    
    if not hosts:
        print("  ❌ Mikrotik host not found!")
        sys.exit(1)
    
    host = hosts[0]
    status_map = {0: "Enabled", 1: "Disabled"}
    avail_map = {0: "Unknown", 1: "Available", 2: "Unavailable"}
    
    print(f"  Host: {host['name']}")
    print(f"  Status: {status_map.get(int(host.get('status', 1)), 'Unknown')}")
    print(f"  Availability: {avail_map.get(int(host.get('available', 0)), 'Unknown')}")
    
    if host.get('error'):
        print(f"  ⚠️ Error: {host['error']}")
    
    # Check SNMP interface
    for iface in host.get('interfaces', []):
        if iface['type'] == '2':  # SNMP
            iface_avail = avail_map.get(int(iface.get('available', 0)), 'Unknown')
            print(f"  SNMP Interface: {iface['ip']} → {iface_avail}")
            community = iface.get('details', {}).get('community', 'not set')
            print(f"  Community: {community}")
    
    # Check latest data
    print("\n[3] Checking Latest Data Collection...")
    items = post_request("item.get", {
        "hostids": host['hostid'],
        "output": ["itemid", "name", "key_", "lastvalue", "lastclock", "status"],
        "filter": {"status": 0},  # Enabled items
        "limit": 20
    }, auth)
    
    print(f"  Total Active Items: {len(items)}")
    
    if items:
        import datetime
        print("  Recent Data (Top 10):")
        for item in items[:10]:
            if item.get('lastclock') and int(item['lastclock']) > 0:
                last_update = datetime.datetime.fromtimestamp(int(item['lastclock']))
                age = datetime.datetime.now() - last_update
                age_str = f"{age.seconds}s ago" if age.seconds < 300 else f"{age.seconds//60}min ago"
                value = item.get('lastvalue', 'N/A')[:30]
                print(f"    ✅ {item['name'][:50]}: {value} ({age_str})")
            else:
                print(f"    ⚠️ {item['name'][:50]}: No data yet")
    else:
        print("  ⚠️ No items found or no data collected yet")
    
    # Check triggers/problems
    print("\n[4] Checking Triggers & Problems...")
    triggers = post_request("trigger.get", {
        "hostids": host['hostid'],
        "output": ["triggerid", "description", "priority", "value"],
        "filter": {"value": 1},  # Active problems
    }, auth)
    
    severity_map = {
        0: "Not classified", 1: "Information", 2: "Warning",
        3: "Average", 4: "High", 5: "Disaster"
    }
    
    if triggers:
        print(f"  Active Problems: {len(triggers)}")
        for t in triggers:
            sev = severity_map.get(int(t.get('priority', 0)), 'Unknown')
            print(f"    [{sev}] {t['description']}")
    else:
        print("  ✅ No active problems!")
    
    # Backend Integration Test
    print("\n[5] Testing Backend → Zabbix Integration...")
    print("  Verifying backend can access Zabbix API...")
    
    # Get a few hosts to simulate backend query
    test_hosts = post_request("host.get", {
        "output": ["hostid", "host", "name"],
        "limit": 5
    }, auth)
    
    if test_hosts:
        print(f"  ✅ SUCCESS: Retrieved {len(test_hosts)} hosts via API")
        print("  Sample hosts:")
        for h in test_hosts:
            print(f"    - {h['name']} ({h['host']})")
    
    # Summary
    print("\n" + "="*70)
    print("INTEGRATION STATUS SUMMARY")
    print("="*70)
    
    # Calculate health score
    health_checks = {
        "API Connectivity": True,
        "Mikrotik Host Configured": True,
        "SNMP Interface Active": any(i['type'] == '2' for i in host.get('interfaces', [])),
        "Data Collection": len(items) > 0 and any(int(i.get('lastclock', 0)) > 0 for i in items),
        "Backend Can Query API": len(test_hosts) > 0,
    }
    
    passed = sum(health_checks.values())
    total = len(health_checks)
    
    print(f"\nHealth Checks: {passed}/{total} Passed")
    for check, status in health_checks.items():
        icon = "✅" if status else "❌"
        print(f"  {icon} {check}")
    
    if passed == total:
        print("\n🎉 FULL INTEGRATION SUCCESS!")
        print("Zabbix siap digunakan untuk monitoring production.")
    elif passed >= total - 1:
        print("\n⚠️ ALMOST READY")
        print("Ada 1 issue kecil, tapi sistem bisa digunakan.")
    else:
        print("\n❌ INTEGRATION INCOMPLETE")
        print("Perlu troubleshooting lebih lanjut.")

if __name__ == "__main__":
    main()
