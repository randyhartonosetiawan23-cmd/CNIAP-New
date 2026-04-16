# Mikrotik SNMP Configuration Guide

## Issue
Zabbix cannot poll Mikrotik Core (10.200.0.1) via SNMP. SNMP service not responding.

## Solution
Enable SNMP service on Mikrotik router with the correct community string.

## Steps to Configure SNMP on Mikrotik

### Option 1: Via Winbox/WebFig (GUI)
1. Connect to Mikrotik (10.200.0.1) via Winbox or WebFig
2. Navigate to: **IP → SNMP**
3. Enable SNMP Service
4. Add Community:
   - Name: `cniap-public`
   - Security: `none` (for v2c)
   - Read Access: Checked
5. Click Apply

### Option 2: Via SSH/Terminal (CLI)
```bash
# Connect to Mikrotik
ssh admin@10.200.0.1

# Enable SNMP
/snmp set enabled=yes

# Add community (if not exists)
/snmp community add name=cniap-public read-access=yes

# Verify configuration
/snmp print
/snmp community print
```

### Expected Output
```
enabled: yes
```

### Option 3: Automated via Mikrotik API (Recommended)
```python
# Using the existing mikrotik_api.py client
# Add method to configure SNMP via REST API
```

## Verification
After configuration, test from Zabbix server:
```bash
docker exec --user root cniap-v2-monitoring-server snmpwalk -v2c -c cniap-public 10.200.0.1 system
```

Expected: Should return system information

## Security Note
- Community string `cniap-public` is for development only
- Production should use SNMPv3 with authentication and encryption
- Consider restricting SNMP access by IP (only allow 10.200.0.254)
