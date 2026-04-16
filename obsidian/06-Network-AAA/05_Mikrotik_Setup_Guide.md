# Mikrotik Setup Guide

## 1. RADIUS Client Configuration
Tell the router to talk to our NMS IP (`192.168.x.x`).

```bash
# Add NMS as RADIUS Server
/radius
add address=192.168.1.10 secret="mysecuresecret" service=hotspot,wireless authentication-port=1812 accounting-port=1813 timeout=3s
```
**Important**: `timeout=300ms` (default) is too short for Python backends. Set to `3s`.

### Visual Flow (Authentication)
```mermaid
sequenceDiagram
    participant User
    participant Mikrotik as NAS (Mikrotik)
    participant NMS as RADIUS (NMS)

    User->>Mikrotik: Connect (SSID)
    Mikrotik->>NMS: Access-Request (User/Pass)
    Note right of NMS: Verifies DB & Profile
    NMS-->>Mikrotik: Access-Accept (Rate-Limit=10M)
    Mikrotik-->>User: Connected (Queues Applied)
```

### Enable Incoming CoA
For "Kick User" to work, the router must accept incoming packets on port 3799.
```bash
/radius incoming
set accept=yes port=3799
```

## 2. Hotspot Configuration
Standard Hotspot setup, but using RADIUS for auth.

```bash
/ip hotspot profile
set [find default=yes] use-radius=yes radius-interim-update=5m
```
**Interim Update**: Sending usage data every 5 mins (`5m`) is crucial for live billing. Default is often empty (never).

## 3. Walled Garden
Allow access to the Payment Gateway without login.
```bash
/ip hotspot walled-garden ip
add dst-host=*midtrans.com action=allow
```

## 4. SNMP Configuration (for Zabbix Monitoring)

Enable SNMP monitoring for integration with Zabbix.

### Via SSH/Terminal
```bash
# Enable SNMP service
/snmp set enabled=yes contact="ICT Admin" location="Server Room"

# Add SNMP community (read-only)
/snmp community add name=cniap-public read-access=yes

# Verify configuration
/snmp print
/snmp community print
```

### Via Winbox/WebFig
1. Navigate to **IP → SNMP**
2. Check **Enabled**
3. Set **Contact**: `ICT Admin`
4. Set **Location**: `Server Room`
5. Click **Communities** tab
6. Add new community:
   - **Name**: `cniap-public`
   - **Read Access**: ✓ Checked
7. Click **Apply**

### Security Notes
- Community `cniap-public` adalah untuk development
- Production harus pakai SNMPv3 dengan authentication
- Pertimbangkan restrict access by IP: `/snmp community set 0 addresses=10.200.0.254/32`

### Verification
Test dari Zabbix server:
```bash
docker exec --user root cniap-v2-monitoring-server snmpwalk -v2c -c cniap-public 10.200.0.1 system
```
Expected: Harus return system information Mikrotik.
