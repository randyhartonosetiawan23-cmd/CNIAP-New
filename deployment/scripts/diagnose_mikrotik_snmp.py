#!/usr/bin/env python3
"""
Mikrotik SNMP Diagnostic Script
Checks firewall, interface binding, and community configuration
"""
import sys
import json
import urllib.request
import urllib.error
import base64
import ssl

MIKROTIK_IP = "10.200.0.1"
MIKROTIK_USER = "admin"
MIKROTIK_PASS = sys.argv[1] if len(sys.argv) > 1 else ""

def mikrotik_request(endpoint, method="GET"):
    """Make authenticated request to Mikrotik REST API."""
    url = f"https://{MIKROTIK_IP}/rest{endpoint}"
    credentials = f"{MIKROTIK_USER}:{MIKROTIK_PASS}"
    b64_credentials = base64.b64encode(credentials.encode()).decode()
    
    headers = {'Authorization': f'Basic {b64_credentials}'}
    ssl._create_default_https_context = ssl._create_unverified_context
    
    req = urllib.request.Request(url, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as response:
            return json.loads(response.read())
    except Exception as e:
        print(f"Error: {e}")
        return None

print("="*60)
print("MIKROTIK SNMP DIAGNOSTIC")
print("="*60)

if not MIKROTIK_PASS:
    print("\nUsage: python3 diagnose_mikrotik_snmp.py <admin_password>")
    print("\nManual checks to perform on Mikrotik:")
    print("\n1. Check SNMP is listening on correct interface:")
    print("   /snmp print")
    print("   Look for: enabled=yes")
    print("\n2. Check firewall rules blocking SNMP (UDP 161):")
    print("   /ip firewall filter print")
    print("   Look for rules blocking UDP 161 from 10.200.0.254")
    print("\n3. Check community configuration:")
    print("   /snmp community print")
    print("   Ensure 'cniap-public' exists with read-access=yes")
    print("\n4. Test from Mikrotik itself:")
    print("   /tool fetch url=snmp://localhost:161 mode=snmp oid=.1.3.6.1.2.1.1.1.0")
    print("\n5. Check if SNMP bound to specific interface:")
    print("   /snmp print")
    print("   If 'trap-community' or 'trap-target' set, might be interface issue")
    sys.exit(1)

print("\n[1] Checking SNMP Status...")
snmp = mikrotik_request("/snmp")
if snmp:
    print(f"  Enabled: {snmp[0].get('enabled', 'unknown')}")
    print(f"  Contact: {snmp[0].get('contact', 'not set')}")
    print(f"  Location: {snmp[0].get('location', 'not set')}")

print("\n[2] Checking SNMP Communities...")
communities = mikrotik_request("/snmp/community")
if communities:
    for c in communities:
        print(f"  - {c.get('name')}: read-access={c.get('read-access', 'no')}")
        if c.get('addresses'):
            print(f"    Restricted to: {c.get('addresses')}")

print("\n[3] Checking Firewall Rules (UDP 161)...")
firewall = mikrotik_request("/ip/firewall/filter")
if firewall:
    blocking_rules = [r for r in firewall if 
                     r.get('protocol') == 'udp' and 
                     (r.get('dst-port') == '161' or r.get('port') == '161') and
                     r.get('action') in ['drop', 'reject']]
    
    if blocking_rules:
        print("  ⚠ Found potentially blocking rules:")
        for rule in blocking_rules:
            print(f"    - Chain: {rule.get('chain')}, Action: {rule.get('action')}")
            print(f"      Src: {rule.get('src-address', 'any')}, Dst: {rule.get('dst-address', 'any')}")
    else:
        print("  ✓ No obvious blocking rules found")

print("\n" + "="*60)
print("RECOMMENDATIONS:")
print("="*60)
print("1. Verify SNMP community 'cniap-public' exists")
print("2. Check firewall allows UDP 161 from 10.200.0.254")
print("3. Test: /tool fetch url=snmp://localhost oid=.1.3.6.1.2.1.1.1.0")
