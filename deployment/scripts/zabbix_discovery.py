import json
import urllib.request
import urllib.error

# Configuration
ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = "cniap_system"
ZABBIX_PASSWORD = "CniapSystem2026!"

def post_request(method, params=None, auth=None):
    payload = {
        "jsonrpc": "2.0",
        "method": method,
        "params": params or {},
        "id": 1,
    }
    
    headers = {'Content-Type': 'application/json'}
    if auth:
        headers['Authorization'] = f"Bearer {auth}"
        
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(ZABBIX_URL, data=data, headers=headers)
    
    try:
        with urllib.request.urlopen(req) as response:
            resp_data = response.read()
            json_resp = json.loads(resp_data)
            if "error" in json_resp:
                raise Exception(f"Zabbix Error: {json_resp['error']}")
            return json_resp.get("result")
    except urllib.error.URLError as e:
        print(f"Connection error: {e}")
        raise

def main():
    print("Authenticating...")
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    print("Authenticated successfully.")

    print("\n--- Creating Zabbix Auto-Discovery Rule ---")
    
    drule_params = {
        "name": "CNIAP Campus Network Discovery",
        "iprange": "10.200.0.0/24,10.0.0.0/24",
        "delay": "1h",
        "status": "0",  # 0 = enabled
        "dchecks": [
            {
                "type": "9",    # ICMP ping
                "key_": "icmpping",
                "ports": "0",
                "snmp_community": "",
                "snmpv3_securityname": "",
                "snmpv3_securitylevel": "0",
                "snmpv3_authpassphrase": "",
                "snmpv3_privpassphrase": "",
                "uniq": "0"
            },
            {
                "type": "4",    # SNMPv2 agent
                "key_": "sysDescr.0",
                "ports": "161",
                "snmp_community": "cniap-public",
                "uniq": "0"
            }
        ]
    }
    
    try:
        # Check if exists
        existing_druules = post_request("drule.get", {"filter": {"name": ["CNIAP Campus Network Discovery"]}}, auth)
        
        if existing_druules:
            print("Discovery Rule already exists, updating...")
            drule_params["druleid"] = existing_druules[0]["druleid"]
            drule_res = post_request("drule.update", drule_params, auth)
            drule_id = drule_res["druleids"][0]
        else:
            print("Creating new Discovery Rule...")
            drule_res = post_request("drule.create", drule_params, auth)
            drule_id = drule_res["druleids"][0]
            
        print(f"✓ Discovery Rule created/updated with ID: {drule_id}")
        
    except Exception as e:
        print(f"✗ Failed to configure Discovery Rule: {e}")

if __name__ == "__main__":
    main()
