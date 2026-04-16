
import asyncio
import json
import urllib.request
import urllib.error
import sys

# Configuration
ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_ADMIN_USER = "Admin"
ZABBIX_ADMIN_PASS = "zabbix"

NEW_USER = "cniap_system"
NEW_PASS = "CniapSystem2026!"
USER_GROUP = "CNIAP API Access"
ROLE_NAME = "Super admin role" # Giving super admin for full API access initially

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
    print("Authenticating as Admin...")
    auth = post_request("user.login", {"username": ZABBIX_ADMIN_USER, "password": ZABBIX_ADMIN_PASS})
    print(f"Authenticated. Token: {auth[:5]}...")

    # 1. Create User Group
    print(f"Checking for User Group: {USER_GROUP}...")
    groups = post_request("usergroup.get", {"filter": {"name": [USER_GROUP]}, "output": ["usrgrpid"]}, auth)
    if groups:
        group_id = groups[0]['usrgrpid']
        print(f"Found User Group ID: {group_id}")
    else:
        print("Creating User Group...")
        # Status 0 = Enabled
        result = post_request("usergroup.create", {"name": USER_GROUP, "users_status": 0}, auth)
        group_id = result['usrgrpids'][0]
        print(f"Created User Group ID: {group_id}")

    # 2. Get Role ID (Super Admin)
    print(f"Finding Role: {ROLE_NAME}...")
    roles = post_request("role.get", {"filter": {"name": [ROLE_NAME]}, "output": ["roleid"]}, auth)
    if not roles:
        print(f"Error: Role '{ROLE_NAME}' not found.")
        sys.exit(1)
    role_id = roles[0]['roleid']
    print(f"Found Role ID: {role_id}")

    # 3. Create/Update User
    print(f"Checking if user '{NEW_USER}' exists...")
    users = post_request("user.get", {"filter": {"username": [NEW_USER]}, "output": ["userid"]}, auth)
    
    if users:
        print(f"User '{NEW_USER}' already exists (ID: {users[0]['userid']}). Updating password...")
        user_id = users[0]['userid']
        post_request("user.update", {"userid": user_id, "passwd": NEW_PASS, "roleid": role_id, "usrgrps": [{"usrgrpid": group_id}]}, auth)
        print("User updated.")
    else:
        print(f"Creating user '{NEW_USER}'...")
        user_params = {
            "username": NEW_USER,
            "passwd": NEW_PASS,
            "roleid": role_id,
            "usrgrps": [{"usrgrpid": group_id}]
        }
        result = post_request("user.create", user_params, auth)
        print(f"User created successfully! ID: {result['userids'][0]}")

if __name__ == "__main__":
    main()
