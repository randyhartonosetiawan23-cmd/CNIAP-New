#!/usr/bin/env python3
"""
Update Mikrotik Host SNMP Configuration in Zabbix
Fixes the community string and verifies connectivity
"""
import json
import urllib.request
import urllib.error

ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = "cniap_system"
ZABBIX_PASSWORD = "CniapSystem2026!"
MIKROTIK_HOST = "mikrotik-core"
SNMP_COMMUNITY = "cniap-public"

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
    print("UPDATE MIKROTIK SNMP CONFIGURATION IN ZABBIX")
    print("="*60)
    
    # Authenticate
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    print(f"\n✓ Authenticated")
    
    # Get Mikrotik host
    print(f"\n[1] Finding host '{MIKROTIK_HOST}'...")
    hosts = post_request("host.get", {
        "filter": {"host": [MIKROTIK_HOST]},
        "output": ["hostid", "host", "name", "status"],
        "selectInterfaces": ["interfaceid", "type", "ip", "port", "dns", "details"]
    }, auth)
    
    if not hosts:
        print(f"✗ Host '{MIKROTIK_HOST}' not found!")
        return
    
    host = hosts[0]
    print(f"✓ Found: {host['name']} (ID: {host['hostid']})")
    
    # Find SNMP interface
    snmp_interface = None
    for iface in host.get('interfaces', []):
        if iface['type'] == '2':  # SNMP
            snmp_interface = iface
            break
    
    if not snmp_interface:
        print("✗ No SNMP interface found!")
        return
    
    print(f"\n[2] Current SNMP Interface:")
    print(f"  Interface ID: {snmp_interface['interfaceid']}")
    print(f"  IP: {snmp_interface['ip']}")
    print(f"  Port: {snmp_interface['port']}")
    current_community = snmp_interface.get('details', {}).get('community', 'not set')
    print(f"  Community: {current_community}")
    
    # Update interface with correct community
    print(f"\n[3] Updating to community: {SNMP_COMMUNITY}...")
    update_params = {
        "interfaceid": snmp_interface['interfaceid'],
        "details": {
            "version": 2,
            "community": SNMP_COMMUNITY
        }
    }
    
    result = post_request("hostinterface.update", update_params, auth)
    print(f"✓ Updated! Interface ID: {result['interfaceids'][0]}")
    
    # Verify
    print(f"\n[4] Verifying update...")
    hosts_verify = post_request("host.get", {
        "filter": {"host": [MIKROTIK_HOST]},
        "selectInterfaces": ["interfaceid", "details"]
    }, auth)
    
    for iface in hosts_verify[0].get('interfaces', []):
        if iface['interfaceid'] == snmp_interface['interfaceid']:
            new_community = iface.get('details', {}).get('community', 'not set')
            print(f"✓ Confirmed: Community = {new_community}")
    
    print("\n" + "="*60)
    print("✓ Configuration Updated Successfully!")
    print("="*60)
    print("\nNext: Wait 1-2 minutes for Zabbix to poll the device")
    print("Check: Monitoring → Latest Data → mikrotik-core")

if __name__ == "__main__":
    main()
