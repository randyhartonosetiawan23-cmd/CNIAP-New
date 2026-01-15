# Discovery API Documentation

## Overview

Network Discovery API allows automated SNMP scanning of network devices and promotion to RADIUS NAS (Network Access Server) for authentication.

**Architecture:** Python Backend ↔ RabbitMQ ↔ Go SNMP Engine ↔ Redis ↔ Python Backend

---

## Endpoints

### 1. Start Network Discovery Scan

**POST** `/api/v1/topology/discovery/scan`

Initiate an asynchronous network discovery scan using SNMP.

#### Request Body

```json
{
  "cidr": "192.168.1.0/24",
  "snmp_community": "public",
  "snmp_version": "2c"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `cidr` | string | Yes | Network CIDR notation (max /24 = 254 hosts) |
| `snmp_community` | string | No | SNMP community string (default: "public") |
| `snmp_version` | string | No | SNMP version: "1", "2c", "3" (default: "2c") |

#### Response (200 OK)

```json
{
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "queued",
  "message": "Network scan started for 192.168.1.0/24"
}
```

#### Error Responses

**400 Bad Request** - Invalid CIDR or too large
```json
{
  "detail": "CIDR too large: 512 hosts (max 254)"
}
```

**500 Internal Server Error** - RabbitMQ connection failed
```json
{
  "detail": "Failed to start scan: Connection refused"
}
```

#### Security

- **Permission Required:** `TOPOLOGY_WRITE`
- **Rate Limit:** 10 requests per minute per user
- **CIDR Limit:** Maximum /24 subnet (254 hosts) to prevent DoS

---

### 2. Get Discovery Scan Results

**GET** `/api/v1/topology/discovery/scan/{request_id}`

Retrieve the results of a discovery scan.

#### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `request_id` | UUID | Scan request ID from start scan response |

#### Response (200 OK)

```json
{
  "request_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "completed",
  "total_hosts": 5,
  "discovered_devices": [
    {
      "ip": "192.168.1.1",
      "status": "online",
      "sys_descr": "Cisco IOS Software, Version 15.2",
      "sys_name": "Core-Switch-01",
      "sys_uptime": 1234567890,
      "sys_contact": "admin@example.com",
      "sys_location": "Server Room A",
      "error": null
    },
    {
      "ip": "192.168.1.10",
      "status": "offline",
      "sys_descr": null,
      "sys_name": null,
      "sys_uptime": null,
      "sys_contact": null,
      "sys_location": null,
      "error": "Connection timeout after 5 seconds"
    }
  ]
}
```

#### Status Values

| Status | Description |
|--------|-------------|
| `online` | Device responded to SNMP queries |
| `offline` | Device unreachable (ICMP/SNMP timeout) |
| `error` | SNMP query failed (wrong community, version mismatch) |

#### Error Responses

**404 Not Found** - Scan results not found or expired (5 minute TTL)
```json
{
  "detail": "Scan results not found or expired"
}
```

#### Security

- **Permission Required:** `TOPOLOGY_READ`
- **Result TTL:** 5 minutes (cached in Redis)

---

### 3. Promote Device to NAS

**POST** `/api/v1/topology/discovery/promote`

Promote a discovered device to RADIUS NAS for authentication.

#### Request Body

```json
{
  "ip": "192.168.1.1",
  "shortname": "core-sw-01",
  "secret": "RadiusSecret123!",
  "description": "Core Switch - Building A",
  "nas_type": "cisco"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `ip` | string | Yes | Device IP address |
| `shortname` | string | Yes | NAS identifier (alphanumeric, no spaces) |
| `secret` | string | Yes | RADIUS shared secret |
| `description` | string | No | Human-readable description |
| `nas_type` | string | No | NAS type: "cisco", "mikrotik", "unifi", "other" (default: "other") |

#### Response (200 OK)

```json
{
  "success": true,
  "message": "Device 192.168.1.1 promoted to NAS",
  "nas_id": 42
}
```

#### Error Responses

**400 Bad Request** - Device already exists as NAS
```json
{
  "detail": "NAS with IP 192.168.1.1 already exists"
}
```

**500 Internal Server Error** - Database error
```json
{
  "detail": "Failed to promote device: Database connection failed"
}
```

#### Security

- **Permission Required:** `TOPOLOGY_WRITE`
- **Audit Logging:** All NAS promotions are logged with user info
- **Secret Encryption:** RADIUS secrets stored encrypted in database

---

## Data Models

### SNMPDeviceInfo

```python
{
  "ip": str,                    # Device IP address
  "status": str,                # "online" | "offline" | "error"
  "sys_descr": str | None,      # System description (OID 1.3.6.1.2.1.1.1.0)
  "sys_name": str | None,       # System name (OID 1.3.6.1.2.1.1.5.0)
  "sys_uptime": int | None,     # System uptime in ticks (OID 1.3.6.1.2.1.1.3.0)
  "sys_contact": str | None,    # System contact (OID 1.3.6.1.2.1.1.4.0)
  "sys_location": str | None,   # System location (OID 1.3.6.1.2.1.1.6.0)
  "error": str | None           # Error message if status != "online"
}
```

---

## Usage Examples

### Example 1: Complete Discovery Flow

```python
import requests
import time

BASE_URL = "https://nms.example.com/api/v1"
TOKEN = "your_jwt_token_here"

headers = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json"
}

# Step 1: Start scan
response = requests.post(
    f"{BASE_URL}/topology/discovery/scan",
    headers=headers,
    json={
        "cidr": "192.168.1.0/24",
        "snmp_community": "public"
    }
)

scan_data = response.json()
request_id = scan_data["request_id"]
print(f"Scan started: {request_id}")

# Step 2: Poll for results (every 5 seconds)
max_attempts = 12  # 1 minute timeout
for attempt in range(max_attempts):
    time.sleep(5)

    response = requests.get(
        f"{BASE_URL}/topology/discovery/scan/{request_id}",
        headers=headers
    )

    if response.status_code == 200:
        result = response.json()
        print(f"Discovered {result['total_hosts']} devices")

        # Step 3: Promote devices to NAS
        for device in result["discovered_devices"]:
            if device["status"] == "online":
                promote_response = requests.post(
                    f"{BASE_URL}/topology/discovery/promote",
                    headers=headers,
                    json={
                        "ip": device["ip"],
                        "shortname": device["sys_name"].lower().replace(" ", "-"),
                        "secret": "YourSecretHere123!",
                        "description": device["sys_descr"],
                        "nas_type": "cisco"
                    }
                )
                print(f"Promoted: {device['ip']}")

        break
    elif response.status_code == 404:
        print(f"Attempt {attempt + 1}/{max_attempts}: Still processing...")
    else:
        print(f"Error: {response.status_code}")
        break
```

### Example 2: Frontend Integration (React/Next.js)

```typescript
// services/discoveryService.ts
import { apiClient } from './apiClient';

interface DiscoveryScanRequest {
  cidr: string;
  snmp_community?: string;
  snmp_version?: string;
}

interface DiscoveredDevice {
  ip: string;
  status: string;
  sys_descr: string | null;
  sys_name: string | null;
  sys_uptime: number | null;
  sys_contact: string | null;
  sys_location: string | null;
  error: string | null;
}

export const discoveryService = {
  async startScan(request: DiscoveryScanRequest) {
    const response = await apiClient.post('/topology/discovery/scan', request);
    return response.data;
  },

  async getScanResult(requestId: string) {
    const response = await apiClient.get(`/topology/discovery/scan/${requestId}`);
    return response.data;
  },

  async promoteToNas(device: DiscoveredDevice, shortname: string, secret: string) {
    const response = await apiClient.post('/topology/discovery/promote', {
      ip: device.ip,
      shortname,
      secret,
      description: device.sys_descr,
      nas_type: 'other'
    });
    return response.data;
  }
};
```

---

## Technical Details

### SNMP OIDs Queried

| OID | Name | Description |
|-----|------|-------------|
| 1.3.6.1.2.1.1.1.0 | sysDescr | Device description and model |
| 1.3.6.1.2.1.1.3.0 | sysUpTime | Time since last reboot (ticks) |
| 1.3.6.1.2.1.1.4.0 | sysContact | Administrative contact |
| 1.3.6.1.2.1.1.5.0 | sysName | Device hostname |
| 1.3.6.1.2.1.1.6.0 | sysLocation | Physical location |

### Performance Characteristics

- **Concurrent Polling:** 50 devices in parallel (Go engine semaphore)
- **Per-Device Timeout:** 5 seconds default
- **Scan Duration:** ~5-10 seconds for /24 subnet (254 hosts)
- **Result Cache TTL:** 5 minutes (Redis)
- **Max CIDR Size:** /24 (254 hosts) to prevent DoS

### Message Queue Flow

```
┌──────────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
│ FastAPI  │────>│ RabbitMQ │────>│Go Engine │────>│  Redis   │
│ Backend  │     │  Queue   │     │   SNMP   │     │  Cache   │
└──────────┘     └──────────┘     └──────────┘     └──────────┘
     │                                                     │
     │                                                     │
     └─────────────────────────────────────────────────────┘
                    Poll for results (check_scan_result)
```

**Queue:** `go.snmp.requests`
**Cache Key:** `taskiq:result:{request_id}`

### Error Handling

| Scenario | Behavior |
|----------|----------|
| Invalid CIDR | HTTP 400 with error message |
| CIDR too large (>/24) | HTTP 400 with limit message |
| RabbitMQ connection failed | HTTP 500, scan not started |
| SNMP timeout | Device marked "offline" in results |
| Wrong SNMP community | Device marked "error" in results |
| Results expired (>5 min) | HTTP 404 on result check |
| NAS already exists | HTTP 400 on promote |

---

## Security Considerations

### Access Control

- All endpoints require authentication (JWT token)
- `TOPOLOGY_READ` permission for viewing scans
- `TOPOLOGY_WRITE` permission for starting scans and promoting devices

### Rate Limiting

- Discovery scans limited to prevent network flooding
- Default: 10 scans per minute per user
- Can be adjusted in FastAPI Limiter config

### Audit Logging

All discovery actions are logged:
- Scan initiated (user, CIDR, timestamp)
- Device promoted to NAS (user, device IP, timestamp)
- Failed promotion attempts (reason)

### Data Protection

- SNMP community strings not logged
- RADIUS secrets encrypted at rest
- Scan results auto-expire after 5 minutes
- No persistent storage of SNMP credentials

---

## Troubleshooting

### Problem: Scan returns no results

**Possible Causes:**
1. Wrong SNMP community string
2. SNMP disabled on target devices
3. Firewall blocking UDP port 161
4. Network unreachable

**Solution:**
- Verify SNMP is enabled: `snmpwalk -v2c -c public 192.168.1.1`
- Check firewall rules: `sudo ufw allow 161/udp`
- Test connectivity: `ping 192.168.1.1`

### Problem: Scan stuck in "queued" status

**Possible Causes:**
1. Go SNMP engine not running
2. RabbitMQ connection lost
3. Redis cache unavailable

**Solution:**
```bash
# Check Go engine status
docker ps | grep go-engine

# Check RabbitMQ queue
docker exec rabbitmq rabbitmqctl list_queues | grep snmp

# Check Redis connection
redis-cli ping
```

### Problem: Device promotion fails

**Possible Causes:**
1. NAS with same IP already exists
2. Invalid shortname format
3. Database connection lost

**Solution:**
```sql
-- Check existing NAS
SELECT * FROM radnas WHERE nasname = '192.168.1.1';

-- Valid shortname: alphanumeric and hyphens only
-- Invalid: "Core Switch 01" (contains spaces)
-- Valid: "core-switch-01"
```

---

## Monitoring & Metrics

### Key Metrics to Monitor

1. **Scan Success Rate:** % of scans that complete successfully
2. **Discovery Duration:** Time from start to completion
3. **Device Online Rate:** % of IPs that respond to SNMP
4. **Promotion Success Rate:** % of devices successfully added as NAS

### Prometheus Metrics

```
# Discovery scans started
discovery_scans_total{status="started"}

# Discovery scans completed
discovery_scans_total{status="completed"}

# Devices discovered
discovery_devices_total{status="online"}

# NAS promotions
nas_promotions_total{status="success"}
```

---

## Related Documentation

- [RADIUS NAS Configuration](./RADIUS_NAS_CONFIG.md)
- [SNMP Integration Guide](./SNMP_INTEGRATION.md)
- [Message Queue Architecture](./RABBITMQ_ARCHITECTURE.md)
- [Go Engine Documentation](../../go_engine/README.md)
