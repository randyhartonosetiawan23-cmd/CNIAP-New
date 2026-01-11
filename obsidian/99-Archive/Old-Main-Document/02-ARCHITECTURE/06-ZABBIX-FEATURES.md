# 📊 Zabbix Complete Feature List & Integration

## 1. Feature Overview

### Status Legend
- ✅ **Implemented** - Ready to use
- 🔴 **TODO** - Needs implementation
- 🟡 **Partial** - Basic setup exists
- 📋 **Future** - Planned for later phase
- ⏸️ **Not Needed** - Not required for our use case

### Priority Legend
- 🔴 **HIGH** - Critical for operation
- 🟡 **MEDIUM** - Important but not blocking
- 🟢 **LOW** - Nice to have

---

## 2. Monitoring Features

### 2.1 Host Monitoring

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **ICMP Ping** | Basic availability check | 🔴 TODO | 🔴 HIGH | Zabbix Agent-less |
| **SNMP v2c** | Device metrics polling | 🔴 TODO | 🔴 HIGH | Zabbix SNMP |
| **SNMP v3** | Encrypted SNMP | 📋 Future | 🟢 LOW | Zabbix SNMP |
| **Zabbix Agent** | OS-level metrics | 📋 Future | 🟢 LOW | Zabbix Agent |
| **JMX Monitoring** | Java app metrics | ⏸️ Not Needed | - | - |
| **IPMI Monitoring** | Hardware sensors | 📋 Future | 🟢 LOW | Zabbix IPMI |

### 2.2 Metrics Collection

| Metric Category | Specific Metrics | Status | Priority |
|-----------------|-----------------|--------|----------|
| **CPU** | Load, utilization per core | 🔴 TODO | 🔴 HIGH |
| **Memory** | Used, free, buffers, cache | 🔴 TODO | 🔴 HIGH |
| **Disk** | Usage, I/O, latency | 🔴 TODO | 🟡 MEDIUM |
| **Network Interfaces** | In/Out bytes, packets, errors | 🔴 TODO | 🔴 HIGH |
| **Interface Status** | Up/Down, speed, duplex | 🔴 TODO | 🔴 HIGH |
| **Wireless Clients** | Client count per AP | 🔴 TODO | 🔴 HIGH |
| **Wireless Signal** | SNR, noise, signal strength | 🔴 TODO | 🟡 MEDIUM |
| **Temperature** | CPU, board temp | 📋 Future | 🟢 LOW |
| **Fan Speed** | Cooling fan RPM | 📋 Future | 🟢 LOW |
| **Power Supply** | PSU status | 📋 Future | 🟢 LOW |
| **Uptime** | System uptime | 🔴 TODO | 🔴 HIGH |
| **Routing Table** | Route count, changes | 📋 Future | 🟢 LOW |
| **BGP/OSPF** | Neighbor status | 📋 Future | 🟢 LOW |

---

## 3. Discovery Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Network Discovery** | Scan IP range for devices | 🔴 TODO | 🔴 HIGH | Zabbix |
| **SNMP Discovery** | Auto-create items from walk | 🔴 TODO | 🔴 HIGH | Zabbix |
| **LLD: Interfaces** | Auto-discover network interfaces | 🔴 TODO | 🔴 HIGH | Zabbix LLD |
| **LLD: Filesystems** | Auto-discover disks | 📋 Future | 🟢 LOW | Zabbix LLD |
| **LLD: CPUs** | Auto-discover CPU cores | 📋 Future | 🟢 LOW | Zabbix LLD |
| **LLD: VLANs** | Auto-discover VLANs | 🔴 TODO | 🟡 MEDIUM | Zabbix LLD |
| **Active Agent Autoregistration** | Agents register themselves | 📋 Future | 🟢 LOW | Zabbix |

---

## 4. Alerting Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Threshold Triggers** | Alert on value > threshold | 🔴 TODO | 🔴 HIGH | Zabbix |
| **Trend Triggers** | Alert on change rate | 📋 Future | 🟡 MEDIUM | Zabbix |
| **Log Triggers** | Alert on log patterns | 📋 Future | 🟢 LOW | Zabbix |
| **Event Correlation** | Group related events | 📋 Future | 🟡 MEDIUM | Zabbix |
| **Service Dependency** | Child affects parent | 🔴 TODO | 🟡 MEDIUM | Zabbix |
| **Maintenance Windows** | Suppress during maintenance | 🔴 TODO | 🟡 MEDIUM | Zabbix |
| **Escalations** | Multi-level notification | 🔴 TODO | 🟡 MEDIUM | Zabbix |
| **Acknowledge** | Ack problems | 🔴 TODO | 🔴 HIGH | Zabbix + FastAPI |
| **Problem Comments** | Add notes to problems | 🔴 TODO | 🟡 MEDIUM | Zabbix + FastAPI |

---

## 5. Notification Media

| Media Type | Description | Status | Priority | Handler |
|------------|-------------|--------|----------|---------|
| **Email** | SMTP notifications | 🔴 TODO | 🔴 HIGH | Zabbix |
| **Webhook** | HTTP POST to CNIAP | 🔴 TODO | 🔴 HIGH | Zabbix → FastAPI |
| **Telegram** | Bot notifications | 📋 Future | 🟡 MEDIUM | Zabbix |
| **SMS** | Text message | 📋 Future | 🟢 LOW | Zabbix |
| **Slack** | Chat notifications | 📋 Future | 🟢 LOW | Zabbix |
| **PagerDuty** | Incident management | 📋 Future | 🟢 LOW | Zabbix |
| **Custom Script** | Execute shell script | 📋 Future | 🟢 LOW | Zabbix |

---

## 6. Visualization Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Dashboards** | Custom metric displays | 🔴 TODO | 🔴 HIGH | Zabbix Web |
| **Graphs** | Time-series charts | 🔴 TODO | 🔴 HIGH | Zabbix Web |
| **Maps** | Network topology visualization | 📋 Future | 🟡 MEDIUM | Zabbix Web |
| **Screens** | Multi-graph layouts | 📋 Future | 🟢 LOW | Zabbix Web |
| **Reports** | Scheduled PDF reports | 📋 Future | 🟡 MEDIUM | Zabbix |
| **SLA Reports** | Availability reports | 📋 Future | 🟡 MEDIUM | Zabbix |
| **Integration Dashboard** | Show in CNIAP | 🔴 TODO | 🔴 HIGH | FastAPI + Frontend |

---

## 7. API Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Host CRUD** | Create/Update/Delete hosts | 🔴 TODO | 🔴 HIGH | Go Engine |
| **Host Group CRUD** | Manage host groups | 🔴 TODO | 🔴 HIGH | Go Engine |
| **Template Assign** | Assign templates to hosts | 🔴 TODO | 🔴 HIGH | Go Engine |
| **Get Problems** | Retrieve active alerts | 🔴 TODO | 🔴 HIGH | Go Engine |
| **Acknowledge Problem** | Ack via API | 🔴 TODO | 🟡 MEDIUM | Go Engine |
| **Get History** | Retrieve metric history | 🔴 TODO | 🔴 HIGH | Go Engine |
| **Get Trends** | Retrieve aggregated data | 📋 Future | 🟡 MEDIUM | Go Engine |
| **Export Config** | Backup templates | 📋 Future | 🟢 LOW | Go Engine |
| **Import Config** | Restore templates | 📋 Future | 🟢 LOW | Go Engine |

---

## 8. Templates (Pre-configured Monitoring)

| Template | Devices | Status | Priority |
|----------|---------|--------|----------|
| **Mikrotik RouterOS** | All Mikrotik devices | 🔴 TODO | 🔴 HIGH |
| **Cisco IOS** | Cisco switches/routers | 📋 Future | 🟢 LOW |
| **Linux Server** | Backend servers | 📋 Future | 🟡 MEDIUM |
| **PostgreSQL** | Database server | 📋 Future | 🟡 MEDIUM |
| **Redis** | Cache server | 📋 Future | 🟢 LOW |
| **Docker Containers** | Container metrics | 📋 Future | 🟢 LOW |
| **Generic SNMP** | Any SNMP device | 🔴 TODO | 🟡 MEDIUM |
| **ICMP Ping** | Basic availability | 🔴 TODO | 🔴 HIGH |

---

## 9. Integration Architecture

```mermaid
flowchart TB
    subgraph "CNIAP"
        API[FastAPI Backend]
        GO[Go Engine]
        FE[Frontend Dashboard]
        DB[(CNIAP DB)]
    end

    subgraph "Zabbix Stack"
        ZS[Zabbix Server<br/>:10051]
        ZW[Zabbix Web<br/>:8081]
        ZDB[(Zabbix DB)]
        ZAPI[Zabbix API<br/>:8081/api_jsonrpc.php]
    end

    subgraph "Network Devices"
        MIKROTIK[Mikrotik APs/Routers]
        SWITCHES[Managed Switches]
        SERVERS[Linux Servers]
    end

    %% Monitoring flow
    MIKROTIK -->|SNMP| ZS
    SWITCHES -->|SNMP| ZS
    SERVERS -->|Agent| ZS
    ZS --> ZDB

    %% Integration flow
    GO -->|Sync Hosts| ZAPI
    GO -->|Get Alerts| ZAPI
    GO -->|Get Metrics| ZAPI
    ZAPI --> ZDB

    ZS -->|Webhook| API
    API -->|Store| DB

    API --> FE
    GO --> API

    style GO fill:#00BCD4,color:#fff
    style ZS fill:#D32F2F,color:#fff
```

---

## 10. Data Sync Strategy

### 10.1 CNIAP → Zabbix (Go Engine)

| Data | Source | Destination | Frequency | Handler |
|------|--------|-------------|-----------|---------|
| NAS/AP hosts | `nas` table | Zabbix Hosts | On change | Go Engine |
| Sites | `sites` table | Host Groups | On change | Go Engine |
| Device status | CNIAP | Zabbix inventory | On change | Go Engine |

### 10.2 Zabbix → CNIAP (Go Engine)

| Data | Source | Destination | Frequency | Handler |
|------|--------|-------------|-----------|---------|
| Active problems | Zabbix API | `monitoring_alerts` | 1 min | Go Engine |
| Interface traffic | Zabbix History | Analytics DB | 5 min | Go Engine |
| Device uptime | Zabbix Items | `device_status` | 5 min | Go Engine |

### 10.3 Alert Flow (Webhook)

```mermaid
sequenceDiagram
    participant ZS as Zabbix Server
    participant API as FastAPI
    participant DB as Database
    participant FE as Frontend

    ZS->>API: POST /webhooks/zabbix<br/>{problem_id, host, trigger}
    API->>DB: INSERT monitoring_alerts
    API->>API: Evaluate escalation rules
    API-->>ZS: 200 OK

    alt Critical Problem
        API->>API: Send email notification
    end

    FE->>API: GET /monitoring/alerts
    API->>DB: SELECT active alerts
    API-->>FE: Alert list
```

---

## 11. Implementation Roadmap

### Phase 1: Basic Monitoring (Priority 🔴)
- [ ] Zabbix server deployment
- [ ] Host sync from CNIAP
- [ ] ICMP ping monitoring
- [ ] SNMP interface monitoring
- [ ] Webhook to CNIAP
- [ ] Basic dashboard in Zabbix

### Phase 2: Enhanced Monitoring (Priority 🟡)
- [ ] Mikrotik template customization
- [ ] Wireless client monitoring
- [ ] Alert escalations
- [ ] Integration dashboard in CNIAP
- [ ] Telegram notifications

### Phase 3: Advanced (Priority 🟢)
- [ ] Network topology maps
- [ ] SLA reporting
- [ ] Server monitoring (PostgreSQL, Redis)
- [ ] Trend analysis

---

_See also: [04-CAPACITY-PLANNING.md](./04-CAPACITY-PLANNING.md) for resource requirements_
