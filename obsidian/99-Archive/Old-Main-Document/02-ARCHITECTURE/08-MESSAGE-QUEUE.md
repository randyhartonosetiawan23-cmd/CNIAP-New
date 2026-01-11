# 🔄 Message Queue & Background Processing Architecture

## 1. System Overview

CNIAP menggunakan arsitektur **asynchronous message queue** untuk background processing:

```mermaid
flowchart TB
    subgraph "Control Plane"
        API[FastAPI Backend<br/>Submit Tasks]
    end

    subgraph "Message Broker"
        RMQ[RabbitMQ<br/>:5672<br/>─────────<br/>Job Distribution<br/>Durable Queues]
    end

    subgraph "Workers"
        W1[TaskIQ Worker 1]
        W2[TaskIQ Worker 2]
        WN[TaskIQ Worker N]
    end

    subgraph "Result Store"
        REDIS[(Redis<br/>:6379<br/>─────────<br/>Job Status<br/>Results)]
    end

    API -->|1. Publish Task| RMQ
    RMQ -->|2. Distribute| W1
    RMQ -->|2. Distribute| W2
    RMQ -->|2. Distribute| WN

    W1 -->|3. Store Result| REDIS
    W2 -->|3. Store Result| REDIS
    WN -->|3. Store Result| REDIS

    API -->|4. Query Status| REDIS

    style RMQ fill:#FF6B00,color:#fff
    style REDIS fill:#DC382D,color:#fff
    style API fill:#4CAF50,color:#fff
```

---

## 2. Component Responsibilities

### 2.1 RabbitMQ - Message Broker

| Aspect | Detail |
|--------|--------|
| **Role** | Primary job distribution broker |
| **Protocol** | AMQP 0.9.1 |
| **Port** | 5672 (AMQP), 15672 (Management UI) |
| **Library** | `taskiq-aio-pika` |

**Why RabbitMQ (vs Redis)?**
| Feature | RabbitMQ | Redis Pub/Sub |
|---------|----------|---------------|
| Guaranteed delivery | ✅ Yes | ❌ No |
| Message persistence | ✅ Durable | ❌ Ephemeral |
| Acknowledgement | ✅ Auto/Manual | ❌ Fire-forget |
| Dead letter queue | ✅ Yes | ❌ No |
| Cross-language | ✅ Native AMQP | ⚠️ Custom |
| Scaling | ✅ Clustering | ⚠️ Limited |

**Configuration (from `taskiq_broker.py`):**
```python
broker = AioPikaBroker(
    url=settings.rabbitmq_url,
    max_channel_number=10,        # Dev: 10, Prod: 100
    declare_exchange=True,        # Explicit exchange
    declare_queues=True,          # Explicit queue declaration
    declare_queues_kwargs={
        "durable": True,          # Survive broker restart
        "arguments": {
            "x-expires": 3600000,  # Queue TTL: 1h (dev), 24h (prod)
        },
    },
)
```

### 2.2 Redis - Result Backend & Cache

| Aspect | Detail |
|--------|--------|
| **Role** | Result storage, cache, session store |
| **Port** | 6379 |
| **Library** | `redis-py`, `taskiq-redis` |

**Redis Database Isolation:**
```
┌─────────────────────────────────────────────────┐
│ Redis Instance                                   │
├─────────────────────────────────────────────────┤
│ DB0: Application Cache                          │
│      - API response cache                       │
│      - Rate limiting                            │
│      - Session tokens                           │
├─────────────────────────────────────────────────┤
│ DB1: TaskIQ Result Backend                      │
│      - taskiq:result:*                          │
│      - taskiq:status:*                          │
│      - Job execution metadata                   │
├─────────────────────────────────────────────────┤
│ DB2: Hotspot MAC Cache                          │
│      - mac_cache:{MAC_ADDRESS}                  │
│      - user:session:{username}                  │
└─────────────────────────────────────────────────┘
```

**Result Backend Configuration:**
```python
result_backend = RedisAsyncResultBackend(
    redis_url="redis://redis:6379/1",  # DB=1 for isolation
    result_ex_time=86400,               # Results expire in 24h
    keep_results=True,                  # Audit trail
)
```

### 2.3 TaskIQ - Task Framework

| Aspect | Detail |
|--------|--------|
| **Role** | Async task execution framework |
| **Style** | Native Python async/await |
| **Library** | `taskiq`, `taskiq-fastapi` |

**Why TaskIQ (vs Celery)?**
| Feature | TaskIQ | Celery |
|---------|--------|--------|
| Async native | ✅ Yes | ⚠️ Wrapper |
| Python 3.12+ | ✅ Native | ⚠️ Compat issues |
| FastAPI integration | ✅ Official | ⚠️ Community |
| Memory usage | ✅ Lower | ❌ Higher |
| Learning curve | ✅ Simple | ⚠️ Complex |
| Ecosystem | ⚠️ Growing | ✅ Mature |

---

## 3. Data Flow Examples

### 3.1 Send Email Notification

```mermaid
sequenceDiagram
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant W as TaskIQ Worker
    participant REDIS as Redis
    participant SMTP as Email Server

    API->>RMQ: send_email.kiq(to, subject, body)
    Note over API: Returns task_id immediately

    RMQ->>W: Deliver task message
    W->>W: Execute send_email()
    W->>SMTP: Send email via SMTP
    SMTP-->>W: OK
    W->>REDIS: SET taskiq:result:{task_id} = SUCCESS

    API->>REDIS: GET taskiq:result:{task_id}
    REDIS-->>API: {status: SUCCESS, sent_at: ...}
```

### 3.2 Sync Zabbix Hosts (Scheduled)

```mermaid
sequenceDiagram
    participant SCHED as TaskIQ Scheduler
    participant RMQ as RabbitMQ
    participant W as TaskIQ Worker
    participant ZABBIX as Zabbix API
    participant DB as PostgreSQL

    Note over SCHED: Cron: every 5 minutes
    SCHED->>RMQ: sync_zabbix_hosts.kiq()

    RMQ->>W: Deliver task
    W->>DB: SELECT * FROM nas WHERE is_active
    DB-->>W: [NAS list]

    loop For each NAS
        W->>ZABBIX: POST /host.get or /host.create
        ZABBIX-->>W: OK
    end

    W->>DB: UPDATE nas SET zabbix_synced_at = NOW()
```

### 3.3 Disconnect RADIUS Session

```mermaid
sequenceDiagram
    participant ADMIN as Admin UI
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant W as TaskIQ Worker
    participant GO as Go Engine
    participant NAS as Mikrotik

    ADMIN->>API: POST /sessions/{id}/disconnect
    API->>RMQ: disconnect_session.kiq(session_id, nas_ip)
    API-->>ADMIN: {status: "queued", task_id: "..."}

    RMQ->>W: Deliver task
    W->>RMQ: Publish to go.coa.requests

    Note over GO: Go Engine consumes CoA request
    GO->>NAS: RADIUS Disconnect-Request (:3799)
    NAS-->>GO: Disconnect-ACK

    GO->>RMQ: Publish result to go.coa.results
    W->>REDIS: SET result = SUCCESS
```

---

## 4. Optimization Configuration

### 4.1 RabbitMQ Optimization

```python
# Connection settings
RABBITMQ_CONFIG = {
    "heartbeat": 60,                    # Keep-alive interval
    "blocked_connection_timeout": 300,   # Timeout if blocked
    "connection_attempts": 3,            # Retry attempts
    "retry_delay": 5,                    # Delay between retries
}

# Channel settings
CHANNEL_CONFIG = {
    "max_channel_number": 100,           # Max parallel channels
    "prefetch_count": 10,                # Jobs per worker before ack
}

# Queue settings (RabbitMQ 4.x compliant)
QUEUE_CONFIG = {
    "durable": True,                     # Survive broker restart
    "arguments": {
        "x-expires": 86400000,           # Queue auto-delete: 24h
        "x-message-ttl": 3600000,        # Message TTL: 1h if unconsumed
        "x-max-length": 10000,           # Max queue size
        "x-overflow": "reject-publish",  # Reject new if full
    },
}
```

**rabbitmq.conf (Production):**
```ini
vm_memory_high_watermark.relative = 0.4
disk_free_limit.absolute = 500MB
channel_max = 100
heartbeat = 60
collect_statistics_interval = 60000
```

### 4.2 Redis Optimization

```python
# Connection pool
REDIS_POOL_CONFIG = {
    "max_connections": 50,               # Max pool size
    "socket_timeout": 5,                 # Read timeout
    "socket_connect_timeout": 5,         # Connect timeout
    "retry_on_timeout": True,            # Auto-retry
}

# Cache TTL settings
CACHE_TTL = {
    "api_response": 300,                 # 5 minutes
    "rate_limit": 60,                    # 1 minute window
    "session": 86400,                    # 24 hours
    "mac_cache": 604800,                 # 7 days
    "taskiq_result": 86400,              # 24 hours
}
```

**redis.conf (Production):**
```ini
maxmemory 512mb
maxmemory-policy allkeys-lru
tcp-keepalive 300
timeout 0
tcp-backlog 511
```

### 4.3 TaskIQ Worker Optimization

```yaml
# docker-compose.yml
taskiq_worker:
  command: >
    taskiq worker
    app.core.taskiq_broker:broker
    --workers 4
    --max-tasks-per-child 100
    --fs-discover
  deploy:
    resources:
      limits:
        memory: 512M
        cpus: "1.0"
```

**Worker Settings:**
| Setting | Value | Purpose |
|---------|-------|---------|
| `--workers` | 4 | Parallel workers |
| `--max-tasks-per-child` | 100 | Restart after N tasks (memory) |
| `--fs-discover` | - | Auto-discover task files |

---

## 5. Task Types & Priorities

### 5.1 Task Categories

| Category | Examples | Priority | Timeout |
|----------|----------|----------|---------|
| **Critical** | CoA disconnect, Alert handler | 0-2 | 30s |
| **High** | Email notification, Session sync | 3-4 | 60s |
| **Normal** | Report generation, Zabbix sync | 5-6 | 5min |
| **Low** | Cleanup, Analytics aggregation | 7-9 | 30min |

### 5.2 Example Task Definitions

```python
from app.core.taskiq_broker import create_task

# Critical: Session disconnect
@create_task(
    task_name="radius.disconnect_session",
    max_retries=3,
    retry_delay=5.0,
    priority=1,
)
async def disconnect_session(session_id: int, nas_ip: str) -> dict:
    """Send RADIUS Disconnect-Request."""
    ...

# High: Send email
@create_task(
    task_name="notification.send_email",
    max_retries=3,
    retry_delay=60.0,
    priority=4,
)
async def send_email(to: str, subject: str, body: str) -> dict:
    """Send email notification."""
    ...

# Normal: Sync to Zabbix
@create_task(
    task_name="zabbix.sync_hosts",
    max_retries=2,
    retry_delay=300.0,
    priority=5,
)
async def sync_zabbix_hosts() -> dict:
    """Synchronize NAS to Zabbix hosts."""
    ...

# Low: Cleanup old sessions
@create_task(
    task_name="maintenance.cleanup_sessions",
    max_retries=1,
    retry_delay=600.0,
    priority=8,
)
async def cleanup_expired_sessions() -> dict:
    """Remove expired RADIUS sessions."""
    ...
```

---

## 6. Monitoring & Debugging

### 6.1 RabbitMQ Management

**Access:** http://localhost:15672 (guest/guest in dev)

| Metric | Alert Threshold |
|--------|-----------------|
| Queue depth | > 1000 messages |
| Consumer count | < 1 per queue |
| Memory usage | > 80% watermark |
| Unacked messages | > 100 |

### 6.2 Redis Monitoring

```bash
# Check memory usage
redis-cli INFO memory

# Check keys by database
redis-cli -n 1 DBSIZE  # TaskIQ results

# Monitor real-time
redis-cli MONITOR
```

### 6.3 TaskIQ Debugging

```bash
# View worker logs
docker logs campus_nms_worker_dev --tail 100

# Check task result
redis-cli -n 1 GET "taskiq:result:{task_id}"

# View pending tasks
docker exec campus_nms_rabbitmq_dev rabbitmqctl list_queues
```

---

## 7. Error Handling & Retry Strategy

```mermaid
flowchart TD
    TASK[Task Execution] --> SUCCESS{Success?}

    SUCCESS -->|Yes| STORE_SUCCESS[Store Result: SUCCESS]
    SUCCESS -->|No| RETRY{Retries Left?}

    RETRY -->|Yes| DELAY[Wait retry_delay]
    DELAY --> REQUEUE[Requeue to RabbitMQ]
    REQUEUE --> TASK

    RETRY -->|No| STORE_FAIL[Store Result: FAILED]
    STORE_FAIL --> DLQ[Dead Letter Queue]

    style SUCCESS fill:#4CAF50,color:#fff
    style STORE_FAIL fill:#f44336,color:#fff
    style DLQ fill:#ff9800,color:#fff
```

**Retry Configuration:**
- Default retries: 3
- Retry delay: Exponential backoff (60s, 120s, 240s)
- Dead letter: Failed after max retries

---

_See also: [04-CAPACITY-PLANNING.md](./04-CAPACITY-PLANNING.md) for resource sizing_
_See also: [07-IMPLEMENTATION-ROADMAP.md](./07-IMPLEMENTATION-ROADMAP.md) for task implementations_
