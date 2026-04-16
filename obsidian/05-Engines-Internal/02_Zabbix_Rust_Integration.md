# Zabbix & Rust Engine Integration Strategy

**Campus Network Management System (v2.3.0)**

> **Strategic Directive:**
> CNIAP Enterprise acts as the **"Brain & Policy Orchestrator"**, while Zabbix serves as the **"Universal Data Collector (Eyes & Ears)"**. The Rust Engine functions as the **"High-Performance Worker (Muscle)"**. This document outlines the architecture, feature sets, and data contracts to seamlessly integrate these components under a Zero Trust and Secure SDLC framework.

---

## 1. Overview & Goals

This system is a hybrid application combining Python's high-level orchestration capabilities with Rust's raw performance and Zabbix's mature monitoring ecosystem.

### Core Components
*   **CNIAP Enterprise (Python/FastAPI)**: The central source of truth for business logic, identity (FreeRADIUS), asset management, and policy enforcement.
*   **Zabbix (External Service)**: The standard-bearer for operational monitoring (up/down status, threshold alerting, historical trending). We do *not* rebuild monitoring; we orchestrate it.
*   **Rust Engine (Sidecar)**: Handles specialized, high-velocity tasks that require low latency or high concurrency (e.g., real-time SNMP polling for thousands of ports, packet inspection, state management).
*   **PostgreSQL 17**: The shared persistence layer for business data and structured logs.
*   **Redis/RabbitMQ**: The message bus for asynchronous task distribution between Python and Rust.

### Philosophy: "Manager of Monitors"
The CNIAP Enterprise does not poll devices for "CPU Load" every minute; Zabbix does that. Instead, the NMS tells Zabbix *which* devices to poll and *who* creates an alert if they fail. When an alert fires, NMS correlates it with user sessions (RADIUS) to determine business impact.

---

## 2. Zabbix Integration Feature Set

The integration focuses on synchronization and event correlation.

### 2.1 Host Onboarding (Synchronization)
*   **Trigger**: Creation or update of a `Nas` device in NMS.
*   **Action**: NMS pushes configuration to Zabbix API.
*   **Features**:
    *   **Auto-Create Host**: When a `Nas` with `is_monitored=True` is created, NMS creates a corresponding Zabbix Host.
    *   **Inventory Sync**: Maps NMS fields (`nasname` -> Interface IP, `description`, `location`) to Zabbix Inventory fields.
    *   **Group Assignment**: Automatically places hosts into Zabbix Host Groups based on NMS topology (Site/Building) or Role (Switch/AP/Router).
    *   **Template Linkage**: Assigns Zabbix Templates based on `Nas.type` (e.g., `Template Net Cisco IOS` for Cisco devices).
    *   **Linkage**: Stores the returned `hostid` in `Nas.zabbix_host_id`.

### 2.2 Event Ingestion Pipeline
*   **Trigger**: Zabbix Alert (Trigger fires).
*   **Action**: Zabbix Webhook -> NMS API Endpoint (`/integrations/zabbix/webhook`).
*   **Features**:
    *   **Incident Creation**: Converts Zabbix Event into an NMS `Incident` or `Alert` record.
    *   **Enrichment**: Decorates the alert with business context (e.g., "This AP serves the Dean's Office").
    *   **Deduplication**: Prevents alert floods using correlation IDs.

### 2.3 Metric Lookup (On-Demand)
*   **Trigger**: User views Device Detail page in NMS Dashboard.
*   **Action**: NMS queries Zabbix API (history.get/item.get).
*   **Features**:
    *   **Live Status**: Fetches latest ICMP ping, CPU load, and Traffic utilization for display widgets.
    *   **Proxy**: NMS acts as a secure proxy; frontend never talks to Zabbix directly.

---

## 3. Rust Engine Feature Set

The Rust Engine handles tasks that require raw speed, concurrency, or protocols not well-supported by standard Zabbix agents.

### 3.1 High-Speed SNMP Poller (Complementary)
*   **Why**: Zabbix is great for trending (5-min intervals). Real-time troubleshooting needs sub-second polling (e.g., "Live Port Traffic" view).
*   **Features**:
    *   **Ad-hoc Polling**: Accepts one-off tasks to poll specific OIDs immediately.
    *   **Bulk Walk**: Efficiently walks OID trees for large switch stacks.
    *   **Target**: Defined by `Nas` fields (`nasname`, `snmp_community`, `snmp_version`, `snmp_port`).

### 3.2 High-Speed Packet Parser
*   **Why**: Processing high-volume RADIUS accounting packets or NetFlow/IPFIX streams in Python causes GIL contention.
*   **Features**:
    *   **Zero-Copy Parsing**: Parses UDP payloads efficiently.
    *   **Validation**: Enforces RFC compliance on attributes.
    *   **Streaming**: Pushes parsed/normalized events to Redis or bulk-inserts to `radacct` / `user_session_events`.

### 3.3 Session/State Manager
*   **Why**: Keeping track of "Who is Online" across 50,000 users requires fast in-memory operations.
*   **Features**:
    *   **Redis Interface**: Manages the "Active Session Table" in Redis.
    *   **Concurrency**: Handles concurrent login/logout events without race conditions.
    *   **Sync**: Periodically flushes state to PostgreSQL for persistence.

### 3.4 Configuration Management (Napalm-style)
*   **Why**: Secure, diff-based configuration pushes require logic often found in Python libraries (Napalm), but Rust offers safer concurrency for mass-updates.
*   **Features**:
    *   **Config Push**: Applies config snippets to devices.
    *   **Diffing**: Compares running-config vs. intended-config.
    *   **Backup**: Stores config snapshots to `ConfigBackup` table.

### Implementation Phases
*   **Phase 1 (Must-Have)**: SNMP Poller (basic), Zabbix Host Sync (Python side), Session Manager (Rust).
*   **Phase 2 (Nice-to-Have)**: Full Config Management, ML-based Anomaly Detection in Rust.

---

## 4. Integration Contracts & Schemas

Clear contracts ensure decoupling between systems.

### 4.1 FastAPI ↔ Zabbix (JSON Payloads)

**Host Payload (NMS -> Zabbix)**
```json
{
  "host": "10.10.1.1",
  "name": "SW-CORE-01",
  "groups": [{"groupid": "12"}],
  "templates": [{"templateid": "10001"}],
  "interfaces": [
    {
      "type": 2, // SNMP
      "main": 1,
      "useip": 1,
      "ip": "10.10.1.1",
      "dns": "",
      "port": "161",
      "details": {
        "version": 2,
        "community": "public"
      }
    }
  ],
  "inventory_mode": 1
}
```

**Event Payload (Zabbix -> NMS)**
```json
{
  "event_id": "90210",
  "trigger_id": "12345",
  "host_id": "10500",
  "host_ip": "10.10.1.1",
  "severity": 4,
  "message": "High CPU Load",
  "timestamp": 1715000000
}
```

### 4.2 FastAPI ↔ Rust Engine (Task Message)

**SNMP Poll Task**
```json
{
  "task_id": "uuid-v4",
  "target_ip": "10.10.1.1",
  "version": "v2c",
  "community": "public",
  "oids": ["1.3.6.1.2.1.1.1.0", "1.3.6.1.2.1.1.3.0"],
  "timeout_ms": 1000
}
```

**Telemetry Result**
```json
{
  "task_id": "uuid-v4",
  "status": "success",
  "data": {
    "1.3.6.1.2.1.1.1.0": "Cisco IOS Software...",
    "1.3.6.1.2.1.1.3.0": 12345678
  },
  "duration_ms": 45
}
```

---

## 5. Security, Zero Trust & Secure SDLC

### 5.1 Zero Trust Principles
*   **Service-to-Service Auth**: Rust Engine and Zabbix API interactions must be authenticated (API Keys/Tokens). The NMS does not implicitly trust the local network.
*   **Least Privilege**: The Zabbix API Token used by NMS should only have permissions to Manage Hosts and read Metrics, not full Admin rights if possible.
*   **Input Validation**: All data coming from Zabbix Webhooks or Rust Workers is strictly validated against Pydantic schemas before processing.

### 5.2 Secure SDLC
*   **Secret Management**: SNMP Communities and Zabbix Tokens are stored as `SecretStr` in code and encrypted in the database (or injected via Vault/Env), never logged.
*   **Audit Logging**: Every action (Zabbix Host Created, Config Pushed via Rust) creates a `SystemLog` entry in PostgreSQL.
*   **Error Handling**: Failures in the Rust Engine or Zabbix API are handled gracefully (retries/circuit breakers) without crashing the main API.
