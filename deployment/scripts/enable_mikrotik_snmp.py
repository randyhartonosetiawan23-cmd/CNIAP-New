#!/usr/bin/env python3
"""
Enable SNMP on Mikrotik Core via REST API
"""
import sys
import json
import urllib.request
import urllib.error
import base64

MIKROTIK_IP = "10.200.0.1"
MIKROTIK_USER = "admin"
MIKROTIK_PASS = "" # User needs to provide
SNMP_COMMUNITY = "cniap-public"

def mikrotik_request(endpoint, method="GET", data=None):
    """Make authenticated request to Mikrotik REST API."""
    url = f"https://{MIKROTIK_IP}/rest{endpoint}"
    
    # Basic auth
    credentials = f"{MIKROTIK_USER}:{MIKROTIK_PASS}"
    b64_credentials = base64.b64encode(credentials.encode()).decode()
    
    headers = {
        'Authorization': f'Basic {b64_credentials}',
        'Content-Type': 'application/json'
    }
    
    # Disable SSL verification (self-signed cert)
    import ssl
    ssl._create_default_https_context = ssl._create_unverified_context
    
    if data:
        data = json.dumps(data).encode('utf-8')
    
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as e:
        print(f"HTTP Error {e.code}: {e.reason}")
        print(e.read().decode())
        raise
    except Exception as e:
        print(f"Error: {e}")
        raise

def main():
    global MIKROTIK_PASS
    if not MIKROTIK_PASS:
        if len(sys.argv) > 1:
            MIKROTIK_PASS = sys.argv[1]
        else:
            print("Error: Please set MIKROTIK_PASS in the script or pass as argument.")
            print("Usage: python3 enable_mikrotik_snmp.py <password>")
            sys.exit(1)
    
    print(f"Connecting to Mikrotik ({MIKROTIK_IP})...")
    
    # 1. Check if SNMP is enabled
    try:
        snmp_status = mikrotik_request("/snmp")
        print(f"Current SNMP status: {snmp_status}")
        
        # 2. Enable SNMP
        print("Enabling SNMP...")
        mikrotik_request("/snmp", method="PUT", data={"enabled": "yes"})
        print("✓ SNMP enabled")
        
        # 3. Check communities
        print("Getting SNMP communities...")
        communities = mikrotik_request("/snmp/community")
        
        # Check if our community exists
        community_exists = any(c.get("name") == SNMP_COMMUNITY for c in communities)
        
        if not community_exists:
            print(f"Adding community: {SNMP_COMMUNITY}...")
            mikrotik_request("/snmp/community", method="PUT", data={
                "name": SNMP_COMMUNITY,
                "read-access": "yes"
            })
            print(f"✓ Community '{SNMP_COMMUNITY}' added")
        else:
            print(f"✓ Community '{SNMP_COMMUNITY}' already exists")
        
        # 4. Verify
        print("\nVerification:")
        snmp_status = mikrotik_request("/snmp")
        print(f"SNMP Enabled: {snmp_status[0].get('enabled')}")
        
        communities = mikrotik_request("/snmp/community")
        print(f"Communities configured: {len(communities)}")
        for c in communities:
            print(f"  - {c.get('name')}: read-access={c.get('read-access', 'no')}")
        
        print("\n✓ SNMP configuration completed!")
        print("\nNext step: Test from Zabbix server:")
        print("  docker exec --user root cniap-v2-monitoring-server snmpwalk -v2c -c cniap-public 10.200.0.1 system")
        
    except Exception as e:
        print(f"\n✗ Error: {e}")
        print("\nManual configuration required. See: deployment/scripts/mikrotik_snmp_guide.md")
        sys.exit(1)

if __name__ == "__main__":
    main()
