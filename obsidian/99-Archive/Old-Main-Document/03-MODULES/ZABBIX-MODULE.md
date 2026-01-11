# 📊 Zabbix Integration Module

## 1. Module Overview

| Aspect | Detail |
|--------|--------|
| **Purpose** | Integrate Zabbix monitoring with CNIAP |
| **Owner** | Platform Team (Go Engine) |
| **Dependencies** | Go Engine, Zabbix API, FastAPI |
| **Integration Type** | Bidirectional sync |

---

## 2. Integration Architecture

```mermaid
flowchart TB
    subgraph "CNIAP"
        API[FastAPI API]
        GO[Go Engine]
        DB[(CNIAP Database)]
    end

    subgraph "Zabbix"
        ZS[Zabbix Server]
        ZAPI[Zabbix API]
        ZDB[(Zabbix DB)]
    end

    subgraph "Network"
        NAS[NAS/AP/Switches]
    end

    %% CNIAP → Zabbix
    API -->|"Trigger sync"| GO
    GO -->|"Create/Update hosts"| ZAPI
    ZAPI --> ZDB

    %% Zabbix → CNIAP
    NAS -->|"SNMP"| ZS
    ZS --> ZDB
    GO -->|"Fetch metrics/alerts"| ZAPI
    GO --> DB
    ZS -->|"Webhook alerts"| API
    API --> DB

    %% Display
    DB --> API

    style GO fill:#00BCD4,color:#fff
    style ZS fill:#D32F2F,color:#fff
```

---

## 3. Sync Features

### 3.1 CNIAP → Zabbix (Outbound)

| Data | Source | Destination | Frequency | Handler |
|------|--------|-------------|-----------|---------|
| NAS/AP hosts | `nas` table | Zabbix Hosts | On create/update | Go Engine |
| Sites | `sites` table | Host Groups | On create/update | Go Engine |
| Device metadata | CNIAP inventory | Zabbix inventory | On update | Go Engine |

### 3.2 Zabbix → CNIAP (Inbound)

| Data | Source | Destination | Frequency | Handler |
|------|--------|-------------|-----------|---------|
| Active problems | Zabbix API | `monitoring_alerts` | Every 1 min | Go Engine |
| Interface traffic | Zabbix History | `device_metrics` | Every 5 min | Go Engine |
| Device uptime | Zabbix Items | `device_status` | Every 5 min | Go Engine |
| Webhook alerts | Zabbix Webhook | `monitoring_alerts` | Real-time | FastAPI |

---

## 4. Host Synchronization

### 4.1 Go Engine Implementation

```go
package zabbix

import (
    "context"
    "fmt"
)

type HostSyncer struct {
    client *ZabbixClient
    db     *Database
}

type NASDevice struct {
    ID          int    `json:"id"`
    Hostname    string `json:"hostname"`
    IPAddress   string `json:"ip_address"`
    SiteID      int    `json:"site_id"`
    DeviceType  string `json:"device_type"`
    Model       string `json:"model"`
    IsActive    bool   `json:"is_active"`
}

func (s *HostSyncer) SyncNASToZabbix(ctx context.Context) error {
    // 1. Get all active NAS from CNIAP
    devices, err := s.db.GetActiveNASDevices(ctx)
    if err != nil {
        return fmt.Errorf("failed to get NAS devices: %w", err)
    }

    // 2. Get existing hosts from Zabbix
    existingHosts, err := s.client.GetHosts(ctx)
    if err != nil {
        return fmt.Errorf("failed to get Zabbix hosts: %w", err)
    }

    hostMap := make(map[string]ZabbixHost)
    for _, h := range existingHosts {
        hostMap[h.Host] = h
    }

    // 3. Sync each device
    for _, device := range devices {
        if existing, ok := hostMap[device.Hostname]; ok {
            // Update existing host
            err = s.updateHost(ctx, existing.HostID, device)
        } else {
            // Create new host
            err = s.createHost(ctx, device)
        }
        if err != nil {
            log.Errorf("Failed to sync device %s: %v", device.Hostname, err)
        }
    }

    return nil
}

func (s *HostSyncer) createHost(ctx context.Context, device NASDevice) error {
    // Get host group for site
    groupID, err := s.getOrCreateHostGroup(ctx, device.SiteID)
    if err != nil {
        return err
    }

    // Get template based on device type
    templateID := s.getTemplateID(device.DeviceType)

    host := ZabbixHostCreate{
        Host:   device.Hostname,
        Name:   fmt.Sprintf("%s (%s)", device.Hostname, device.Model),
        Groups: []HostGroup{{GroupID: groupID}},
        Interfaces: []HostInterface{{
            Type:  1, // Agent
            Main:  1,
            UseIP: 1,
            IP:    device.IPAddress,
            DNS:   "",
            Port:  "161", // SNMP
        }},
        Templates: []Template{{TemplateID: templateID}},
        Inventory: map[string]string{
            "model":      device.Model,
            "type":       device.DeviceType,
            "cniap_id":   fmt.Sprintf("%d", device.ID),
        },
    }

    _, err = s.client.CreateHost(ctx, host)
    return err
}
```

### 4.2 Zabbix API Client

```go
package zabbix

import (
    "bytes"
    "encoding/json"
    "net/http"
)

type ZabbixClient struct {
    URL      string
    Token    string
    httpClient *http.Client
}

type APIRequest struct {
    JSONRPC string      `json:"jsonrpc"`
    Method  string      `json:"method"`
    Params  interface{} `json:"params"`
    ID      int         `json:"id"`
    Auth    string      `json:"auth,omitempty"`
}

type APIResponse struct {
    JSONRPC string          `json:"jsonrpc"`
    Result  json.RawMessage `json:"result"`
    Error   *APIError       `json:"error,omitempty"`
    ID      int             `json:"id"`
}

func (c *ZabbixClient) Call(method string, params interface{}) (json.RawMessage, error) {
    req := APIRequest{
        JSONRPC: "2.0",
        Method:  method,
        Params:  params,
        ID:      1,
        Auth:    c.Token,
    }

    body, _ := json.Marshal(req)
    resp, err := c.httpClient.Post(c.URL, "application/json", bytes.NewReader(body))
    if err != nil {
        return nil, err
    }
    defer resp.Body.Close()

    var apiResp APIResponse
    json.NewDecoder(resp.Body).Decode(&apiResp)

    if apiResp.Error != nil {
        return nil, fmt.Errorf("Zabbix API error: %s", apiResp.Error.Message)
    }

    return apiResp.Result, nil
}

func (c *ZabbixClient) GetHosts(ctx context.Context) ([]ZabbixHost, error) {
    result, err := c.Call("host.get", map[string]interface{}{
        "output": []string{"hostid", "host", "name", "status"},
    })
    if err != nil {
        return nil, err
    }

    var hosts []ZabbixHost
    json.Unmarshal(result, &hosts)
    return hosts, nil
}
```

---

## 5. Alert Integration

### 5.1 Webhook Receiver (FastAPI)

```python
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])

class ZabbixAlert(BaseModel):
    """Zabbix webhook payload."""
    event_id: str
    trigger_id: str
    trigger_name: str
    host: str
    host_ip: str
    severity: str  # "Disaster", "High", "Average", "Warning", "Information"
    status: str    # "PROBLEM" or "OK"
    event_time: str
    recovery_time: str | None = None

@router.post("/zabbix")
async def receive_zabbix_alert(alert: ZabbixAlert, db: AsyncSession = Depends(get_db)):
    """Receive and store Zabbix alert."""

    # Map Zabbix severity to CNIAP severity
    severity_map = {
        "Disaster": "critical",
        "High": "high",
        "Average": "medium",
        "Warning": "warning",
        "Information": "info",
    }

    # Create or update alert
    if alert.status == "PROBLEM":
        await db.execute(
            """
            INSERT INTO monitoring_alerts (
                source, external_id, host, host_ip, severity,
                title, status, triggered_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (source, external_id) DO UPDATE SET
                status = $7, updated_at = NOW()
            """,
            "zabbix",
            alert.event_id,
            alert.host,
            alert.host_ip,
            severity_map.get(alert.severity, "info"),
            alert.trigger_name,
            "active",
            alert.event_time,
        )
    else:  # OK = resolved
        await db.execute(
            """
            UPDATE monitoring_alerts
            SET status = 'resolved', resolved_at = $3, updated_at = NOW()
            WHERE source = 'zabbix' AND external_id = $1 AND host = $2
            """,
            alert.event_id,
            alert.host,
            alert.recovery_time,
        )

    return {"status": "ok"}
```

### 5.2 Zabbix Webhook Configuration

```
URL: https://cniap.example.com/api/v1/webhooks/zabbix
HTTP method: POST
Content-Type: application/json

Body:
{
    "event_id": "{EVENT.ID}",
    "trigger_id": "{TRIGGER.ID}",
    "trigger_name": "{TRIGGER.NAME}",
    "host": "{HOST.NAME}",
    "host_ip": "{HOST.IP}",
    "severity": "{TRIGGER.SEVERITY}",
    "status": "{EVENT.STATUS}",
    "event_time": "{EVENT.DATE} {EVENT.TIME}",
    "recovery_time": "{EVENT.RECOVERY.DATE} {EVENT.RECOVERY.TIME}"
}
```

---

## 6. Database Schema

### 6.1 monitoring_alerts

```sql
CREATE TABLE monitoring_alerts (
    id BIGSERIAL PRIMARY KEY,
    source VARCHAR(50) NOT NULL,  -- 'zabbix', 'internal'
    external_id VARCHAR(100),
    host VARCHAR(255) NOT NULL,
    host_ip INET,
    severity VARCHAR(20) NOT NULL,  -- critical, high, medium, warning, info
    title VARCHAR(500) NOT NULL,
    description TEXT,
    status VARCHAR(20) DEFAULT 'active',  -- active, acknowledged, resolved
    triggered_at TIMESTAMPTZ NOT NULL,
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by VARCHAR(100),
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(source, external_id)
);

CREATE INDEX idx_alerts_status ON monitoring_alerts(status);
CREATE INDEX idx_alerts_severity ON monitoring_alerts(severity);
CREATE INDEX idx_alerts_host ON monitoring_alerts(host);
```

---

## 7. API Endpoints

```http
# Monitoring Alerts
GET    /api/v1/monitoring/alerts             # List alerts
GET    /api/v1/monitoring/alerts/{id}        # Get alert details
POST   /api/v1/monitoring/alerts/{id}/ack    # Acknowledge alert
POST   /api/v1/monitoring/alerts/{id}/resolve # Resolve alert

# Device Metrics (via Zabbix)
GET    /api/v1/monitoring/devices/{id}/metrics
GET    /api/v1/monitoring/devices/{id}/availability
GET    /api/v1/monitoring/devices/{id}/traffic

# Sync Control
POST   /api/v1/monitoring/sync/hosts         # Trigger host sync
GET    /api/v1/monitoring/sync/status        # Get sync status
```

---

_See also: [06-ZABBIX-FEATURES.md](../02-ARCHITECTURE/06-ZABBIX-FEATURES.md) for complete feature list_
