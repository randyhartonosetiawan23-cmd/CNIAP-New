#!/usr/bin/env python3
"""
Configure All Infrastructure Hosts in Zabbix
Adds Backend, Database, Redis, RabbitMQ monitoring
"""
import json
import urllib.request
import urllib.error
import sys

ZABBIX_URL = "http://127.0.0.1:8081/api_jsonrpc.php"
ZABBIX_USER = "cniap_system"
ZABBIX_PASSWORD = "CniapSystem2026!"

# Infrastructure to add
INFRASTRUCTURE = [
    {
        "host": "cniap-backend",
        "name": "CNIAP Backend API",
        "ip": "backend",  # Docker service name resolves internally
        "groups": ["Applications", "Linux servers"],
        "templates": ["Linux by Zabbix agent"],
        "agent": True
    },
    {
        "host": "cniap-database",
        "name": "CNIAP Database (TimescaleDB)",
        "ip": "db",
        "groups": ["Databases"],
        "templates": ["PostgreSQL by Zabbix agent 2"],
        "agent": True
    },
    {
        "host": "cniap-redis",
        "name": "CNIAP Redis Cache",
        "ip": "redis",
        "groups": ["Applications"],
        "templates": ["Redis by Zabbix agent 2"],
        "agent": True
    },
    {
        "host": "cniap-rabbitmq",
        "name": "CNIAP RabbitMQ Message Broker",
        "ip": "rabbitmq",
        "groups": ["Applications"],
        "templates": ["RabbitMQ by HTTP"],
        "agent": False,  # Uses HTTP API
        "http_port": 15672
    }
]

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

def get_or_create_group(auth, group_name):
    """Get group ID or create if not exists."""
    groups = post_request("hostgroup.get", {"filter": {"name": [group_name]}, "output": ["groupid"]}, auth)
    if groups:
        return groups[0]['groupid']
    
    result = post_request("hostgroup.create", {"name": group_name}, auth)
    return result['groupids'][0]

def get_template_id(auth, template_name):
    """Get template ID by name."""
    templates = post_request("template.get", {"filter": {"name": [template_name]}, "output": ["templateid"]}, auth)
    if not templates:
        print(f"  ⚠ Template '{template_name}' not found, skipping")
        return None
    return templates[0]['templateid']

def main():
    print("="*60)
    print("ZABBIX INFRASTRUCTURE HOST CONFIGURATION")
    print("="*60)
    
    # Authenticate
    print("\n[1] Authenticating...")
    auth = post_request("user.login", {"username": ZABBIX_USER, "password": ZABBIX_PASSWORD})
    print(f"✓ Authenticated as {ZABBIX_USER}")
    
    # Process each infrastructure component
    for idx, infra in enumerate(INFRASTRUCTURE, 1):
        print(f"\n[{idx+1}] Configuring: {infra['name']}")
        
        # Get/Create groups
        group_ids = []
        for group_name in infra['groups']:
            gid = get_or_create_group(auth, group_name)
            group_ids.append(gid)
            print(f"  ✓ Group: {group_name} (ID: {gid})")
        
        # Get templates
        template_ids = []
        for template_name in infra['templates']:
            tid = get_template_id(auth, template_name)
            if tid:
                template_ids.append(tid)
                print(f"  ✓ Template: {template_name} (ID: {tid})")
        
        # Check if host exists
        existing = post_request("host.get", {"filter": {"host": [infra['host']]}, "output": ["hostid"]}, auth)
        
        if existing:
            print(f"  ℹ Host '{infra['host']}' already exists, skipping creation")
            continue
        
        # Create host
        interface = {
            "type": 1,  # Zabbix agent
            "main": 1,
            "useip": 0,  # Use DNS instead of IP
            "ip": "",
            "dns": infra['ip'],  # The 'ip' field here holds the dns name (e.g., 'backend', 'db')
            "port": "10050" if infra.get('agent') else str(infra.get('http_port', 80))
        }
        
        host_params = {
            "host": infra['host'],
            "name": infra['name'],
            "interfaces": [interface],
            "groups": [{"groupid": gid} for gid in group_ids],
            "templates": [{"templateid": tid} for tid in template_ids] if template_ids else []
        }
        
        try:
            result = post_request("host.create", host_params, auth)
            print(f"  ✓ Host created! ID: {result['hostids'][0]}")
        except Exception as e:
            print(f"  ✗ Failed to create host: {e}")
    
    print("\n" + "="*60)
    print("✓ Configuration Complete!")
    print("="*60)
    print("\nNote: For hosts using Zabbix Agent, you need to:")
    print("1. Install zabbix-agent2 in the target containers")
    print("2. Configure agent to allow connections from Zabbix server")
    print("\nFor RabbitMQ HTTP monitoring:")
    print("1. Enable management plugin")
    print("2. Create user with monitoring permissions")

if __name__ == "__main__":
    main()
