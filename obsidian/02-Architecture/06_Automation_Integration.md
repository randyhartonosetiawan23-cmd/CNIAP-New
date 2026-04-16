# Automation Integration Architecture

## 1. Overview

CNIAP implements a **Hybrid Event-Driven Automation Architecture** designed to balance high-speed execution (Go) with complex logic handling (Python). The system uses **RabbitMQ** as the central message bus to orchestrate tasks across disparate engines.

### 1.1 High-Level Diagram

```mermaid
graph TD
    User[User / UI] -->|API Request| Backend[Backend Core / API]
    Backend -->|Store State| DB[(TimescaleDB)]
    
    subgraph "Orchestration"
        Backend -->|Publish Job| RMQ[RabbitMQ Broker]
    end
    
    subgraph "Execution Engines"
        RMQ -->|Consume: go_engine_jobs| GoEng[Go Engine]
        RMQ -->|Consume: taskiq_tasks| PyWork[Python Worker / Nornir]
        Backend -->|REST API| AWX[Ansible AWX / Tower]
    end
    
    GoEng -->|SNMP / CoA / SSH| Devices[Network Devices]
    PyWork -->|Netmiko / Napalm| Devices
    AWX -->|Ansible Playbook| Devices
    
    GoEng -.->|Update Status| Redis[(Redis Cache)]
    PyWork -.->|Update Result| Redis
```

---

## 2. Component Roles & Responsibilities

### 2.1 Backend Core (The Orchestrator)
*   **Role**: Central control plane for automation.
*   **Key Services**:
    *   `AutomationService`: Manages Config Templates (Jinja2) and Job Records.
    *   `JobQueue`: Handles internal rate limiting and job dispatch.
    *   `TaskIQBroker`: Interface to publish messages to RabbitMQ.
*   **Responsibility**:
    *   Validates user intent and permissions (RBAC).
    *   Persists job state (Pending, Running, Success, Failed) in PostgreSQL.
    *   Routes jobs to the appropriate engine queue based on task type.

### 2.2 Go Engine (The Speed Layer)
*   **Tech Stack**: Golang, Sarama (Kafka/RabbitMQ client), GoSNMP.
*   **Queue**: `go_engine_jobs`
*   **Primary Tasks**:
    *   **SNMP Polling**: High-frequency interface statistics collection.
    *   **Radius CoA**: Instant user session termination (Disconnect-Request).
    *   **Simple Exec**: Fast, ad-hoc SSH command execution (e.g., `show interfaces`).
    *   **ZTP (Zero Touch Provisioning)**: DHCP listener and bootstrap script delivery.
*   **Performance**: Capable of handling thousands of concurrent goroutines for massive parallel execution.

### 2.3 Python Worker / Nornir (The Logic Layer)
*   **Tech Stack**: Python 3.13, TaskIQ, Nornir, Netmiko, NAPALM.
*   **Queue**: `cniap_backend_worker`
*   **Primary Tasks**:
    *   **Config Management**: Complex configuration push using Jinja2 templates.
    *   **Compliance Auditing**: Parsing running config (TextFSM/Genie) and validating against Golden Rules.
    *   **Rollback**: Calculating diffs and restoring previous checkpoints.
    *   **Backup**: Multi-vendor configuration backup and versioning.
*   **Flexibility**: Handles extensive vendor-specific logic and edge cases that are difficult to implement in Go.

### 2.4 Ansible AWX Integration (The Enterprise Connector)
*   **Tech Stack**: Ansible Tower / AWX (External Service).
*   **Integration Method**: REST API (Controller) + Webhooks (Callback).
*   **Use Case**:
    *   Leveraging existing legacy playbooks.
    *   Complex multi-domain workflows (e.g., Network + Server + Cloud config).
*   **Flow**:
    1.  Backend calls `POST /api/v2/job_templates/{id}/launch/`.
    2.  AWX executes the playbook.
    3.  AWX sends status updates via Webhook to CNIAP Backend.

---

## 3. Key Workflows

### 3.1 Configuration Deployment
1.  **Intent**: User selects a "VLAN Provisioning" template and targets 50 switches.
2.  **Orchestration**: Backend validates Jinja2 syntax and creates a `ConfigDeployment` record (Status: PENDING).
3.  **Dispatch**: A task is published to `taskiq_tasks` with payload `{"task": "deploy_config", "template_id": "...", "targets": [...]}`.
4.  **Execution**:
    *   Python Worker picks up the task.
    *   **Nornir** initializes connections to 50 devices (threaded).
    *   **Pre-Check**: Validates current state.
    *   **Push**: Applies config.
    *   **Post-Check**: Verifies connectivity.
5.  **Result**: Worker updates Job status to SUCCESS and logs the diff output to database.

### 3.2 Automated Remediation (Security)
1.  **Trigger**: Rust Engine (NetFlow) detects DDoS pattern from a specific User IP.
2.  **Decision**: Policy Engine evaluates rules and decides to **Block User**.
3.  **Dispatch**: Backend publishes a high-priority message to `go_engine_jobs`.
4.  **Execution**:
    *   Go Engine receives the `CoA_Disconnect` request.
    *   Identifies the NAS IP and Session ID from Redis (Hotspot Cache).
    *   Sends RADIUS Packet of Disconnect (PoD) to the switch.
5.  **Result**: Switch drops the user port immediately. Go Engine confirms via ACK.

### 3.3 Zero Touch Provisioning (ZTP)
1.  **Discovery**: Unconfigured switch boots and requests DHCP.
2.  **Detection**: Go Engine (running DHCP Relay/Listener) sees a request from a recognized OUI but unknown IP.
3.  **Provisioning**:
    *   Go Engine checks the `ZtpProfile` database.
    *   If matched, serves a specific bootfile/script URL (via TFTP/HTTP).
    *   Switch executes the script, setting up management IP and SSH user.
4.  **Onboarding**: Switch calls back to CNIAP API to register itself as "Onboarded".
5.  **Day-1 Config**: Backend automatically triggers a "Base Config" Nornir job for the new device.

---

## 4. Job Queue & Reliability

CNIAP uses a robust queueing mechanism to ensure reliability:
*   **Durable Queues**: Tasks persist in RabbitMQ even if services restart.
*   **Ack Mode**: Workers only acknowledge (ACK) a message after successful processing. If a worker crashes mid-task, the message is re-queued.
*   **Rate Limiting**: `JobQueue` service limits concurrent SSH connections per device to prevent DoS-ing the network equipment.
*   **Result Backend**: Tasks status and return values are stored in Redis (with 24h TTL) for immediate UI feedback and permanently archived in PostgreSQL for audit trails.
