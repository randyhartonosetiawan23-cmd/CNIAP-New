#!/usr/bin/env python3
"""
Enable Zabbix Actions for Alerting
Activates all default actions for problem notifications
"""
import json
import urllib.request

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
    print("ENABLE ZABBIX ACTIONS")
    print("="*60)
    
    # Authenticate
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    print("\n✓ Authenticated")
    
    # Get all actions
    print("\n[1] Getting all actions...")
    actions = post_request("action.get", {
        "output": ["actionid", "name", "status", "eventsource"],
        "selectOperations": "extend"
    }, auth)
    
    print(f"Found {len(actions)} actions:")
    for action in actions:
        status = "Enabled" if action.get('status') == '0' else "Disabled"
        print(f"  - {action['name']}: {status}")
    
    # Enable all disabled actions
    disabled_actions = [a for a in actions if a.get('status') == '1']
    
    if not disabled_actions:
        print("\n✓ All actions already enabled!")
        return
    
    print(f"\n[2] Enabling {len(disabled_actions)} disabled actions...")
    for action in disabled_actions:
        try:
            post_request("action.update", {
                "actionid": action['actionid'],
                "status": 0  # 0 = Enabled
            }, auth)
            print(f"  ✓ Enabled: {action['name']}")
        except Exception as e:
            print(f"  ✗ Failed: {action['name']} - {e}")
    
    print("\n" + "="*60)
    print("✓ Actions Configuration Complete!")
    print("="*60)
    print("\nNote: For email alerts, configure:")
    print("1. Administration → Media types → Email")
    print("2. Set SMTP server details")
    print("3. Add media to user accounts")

if __name__ == "__main__":
    main()
