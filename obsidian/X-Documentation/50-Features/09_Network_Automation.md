# Fitur: Network Automation (Otomasi Jaringan)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/automation/`  
> **Engine**: Go Engine (`go_engine/`) untuk eksekusi paralel

---

## 1. Overview

### 1.1 Tujuan Bisnis
Network Automation menyediakan kemampuan untuk mengotomasi tugas-tugas jaringan berulang:
- **Configuration Push**: Deploy konfigurasi ke multiple devices
- **Template Engine**: Jinja2-based config templating
- **Scheduled Tasks**: Penjadwalan tugas otomatis
- **Compliance Check**: Verifikasi konfigurasi terhadap baseline
- **Bulk Operations**: Operasi massal dengan paralelisasi

### 1.2 Kapabilitas Utama
- ✅ Multi-vendor support (Cisco, MikroTik, Aruba, Ubiquiti, Juniper)
- ✅ SSH/Netconf/REST API connectivity
- ✅ Template-based configuration
- ✅ Rollback capability
- ✅ Dry-run mode (preview changes)
- ✅ Scheduled execution dengan cron syntax
- ✅ Execution history & audit
- ✅ Parallel execution via Go Engine

---

## 2. Arsitektur

### 2.1 Diagram Komponen
```
┌─────────────────────────────────────────────────────────────┐
│                  NETWORK AUTOMATION DOMAIN                   │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │ Template API │    │  Task API    │    │  Job API      │  │
│  │/api/templates│    │ /api/tasks   │    │  /api/jobs    │  │
│  └──────┬───────┘    └──────┬───────┘    └───────┬───────┘  │
│         │                   │                     │          │
│         ▼                   ▼                     ▼          │
│  ┌──────────────────────────────────────────────────────────┐│
│  │               Automation Service Layer                   ││
│  │  ┌────────────────┐  ┌────────────────┐  ┌────────────┐  ││
│  │  │TemplateService │  │  TaskService   │  │ JobService │  ││
│  │  └────────────────┘  └────────────────┘  └────────────┘  ││
│  └──────────────────────────────────────────────────────────┘│
│                            │                                 │
│                            ▼                                 │
│  ┌──────────────────────────────────────────────────────────┐│
│  │                    Message Queue                          ││
│  │                     (RabbitMQ)                            ││
│  └─────────────────────────┬────────────────────────────────┘│
│                            │                                 │
└────────────────────────────┼─────────────────────────────────┘
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                    GO ENGINE (Executor)                      │
├─────────────────────────────────────────────────────────────┤
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐ │
│  │  SSH Driver    │  │ Netconf Driver │  │  REST Driver   │ │
│  └───────┬────────┘  └───────┬────────┘  └───────┬────────┘ │
│          │                   │                   │          │
│          ▼                   ▼                   ▼          │
│  ┌───────────────────────────────────────────────────────┐  │
│  │              Parallel Execution Engine                │  │
│  │              (Goroutines + Worker Pool)               │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Job Execution Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  User    │    │ Backend  │    │ RabbitMQ │    │Go Engine │
│          │    │ (Python) │    │          │    │          │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Create Job    │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Render Template               │
     │               │ + Validate    │               │
     │               │               │               │
     │               │ Publish Job   │               │
     │               │──────────────>│               │
     │               │               │               │
     │               │               │ Consume Job   │
     │               │               │──────────────>│
     │               │               │               │
     │               │               │               │ Execute
     │               │               │               │ (parallel)
     │               │               │               │
     │               │               │ Report Result │
     │               │               │<──────────────│
     │               │               │               │
     │               │ Update Status │               │
     │               │<──────────────│               │
     │               │               │               │
     │ Job Complete  │               │               │
     │<──────────────│               │               │
```

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    Template ||--o{ Job : "uses"
    Task ||--o{ Job : "triggers"
    Job ||--o{ JobResult : "has"
    Job ||--o{ Device : "targets"
    
    Template {
        uuid id PK
        string name
        enum vendor
        string description
        text content
        json variables
        int version
        boolean is_active
    }
    
    Task {
        uuid id PK
        string name
        uuid template_id FK
        json target_devices
        json variables
        string schedule
        boolean is_active
        datetime last_run
        datetime next_run
    }
    
    Job {
        uuid id PK
        uuid task_id FK
        uuid template_id FK
        json targets
        json rendered_config
        enum status
        datetime started_at
        datetime completed_at
        string triggered_by
    }
    
    JobResult {
        uuid id PK
        uuid job_id FK
        uuid device_id FK
        enum status
        text output
        text error
        int duration_ms
    }
```

### 3.2 Tabel Database

#### `automation_templates`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `name` | VARCHAR(100) | UNIQUE, NOT NULL | Nama template |
| `vendor` | ENUM | NOT NULL | cisco/mikrotik/aruba/juniper/generic |
| `description` | TEXT | | Deskripsi |
| `content` | TEXT | NOT NULL | Jinja2 template content |
| `variables` | JSONB | | Schema variabel yang diperlukan |
| `version` | INTEGER | DEFAULT 1 | Version number |
| `is_active` | BOOLEAN | DEFAULT true | Status aktif |

#### `automation_jobs`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `task_id` | UUID | FK → tasks | Task yang memicu (nullable) |
| `template_id` | UUID | FK → templates | Template yang digunakan |
| `targets` | JSONB | NOT NULL | List target devices |
| `variables` | JSONB | | Variables untuk rendering |
| `rendered_config` | TEXT | | Rendered configuration |
| `status` | ENUM | DEFAULT 'pending' | pending/running/completed/failed |
| `dry_run` | BOOLEAN | DEFAULT false | Preview mode |
| `started_at` | TIMESTAMPTZ | | Waktu mulai |
| `completed_at` | TIMESTAMPTZ | | Waktu selesai |
| `triggered_by` | VARCHAR(100) | | user/scheduler/api |

---

## 4. API Endpoints

### 4.1 Template Management
```
GET    /api/v1/automation/templates              # List templates
POST   /api/v1/automation/templates              # Create template
GET    /api/v1/automation/templates/{id}         # Get template
PUT    /api/v1/automation/templates/{id}         # Update template
DELETE /api/v1/automation/templates/{id}         # Delete template
POST   /api/v1/automation/templates/{id}/render  # Preview rendered config
POST   /api/v1/automation/templates/{id}/validate # Validate template syntax
```

### 4.2 Task Management (Scheduled Jobs)
```
GET    /api/v1/automation/tasks                  # List scheduled tasks
POST   /api/v1/automation/tasks                  # Create task
GET    /api/v1/automation/tasks/{id}             # Get task
PUT    /api/v1/automation/tasks/{id}             # Update task
DELETE /api/v1/automation/tasks/{id}             # Delete task
POST   /api/v1/automation/tasks/{id}/run         # Trigger task manually
POST   /api/v1/automation/tasks/{id}/pause       # Pause scheduled task
POST   /api/v1/automation/tasks/{id}/resume      # Resume task
```

### 4.3 Job Execution
```
GET    /api/v1/automation/jobs                   # List jobs
POST   /api/v1/automation/jobs                   # Create & execute job
GET    /api/v1/automation/jobs/{id}              # Get job detail
GET    /api/v1/automation/jobs/{id}/results      # Get device results
POST   /api/v1/automation/jobs/{id}/cancel       # Cancel running job
POST   /api/v1/automation/jobs/{id}/retry        # Retry failed job
GET    /api/v1/automation/jobs/{id}/log          # Get execution log
```

### 4.4 Contoh Request/Response

#### Create and Execute Job
```http
POST /api/v1/automation/jobs
Content-Type: application/json

{
  "template_id": "550e8400-e29b-41d4-a716-446655440000",
  "targets": [
    {"device_id": "dev-001", "hostname": "sw-core-01"},
    {"device_id": "dev-002", "hostname": "sw-core-02"},
    {"device_id": "dev-003", "hostname": "sw-access-01"}
  ],
  "variables": {
    "vlan_id": 100,
    "vlan_name": "GUEST_WIFI",
    "description": "Guest wireless VLAN"
  },
  "dry_run": false,
  "notification": {
    "on_complete": true,
    "email": "admin@campus.edu"
  }
}
```

**Response (202 Accepted):**
```json
{
  "job_id": "770e8400-e29b-41d4-a716-446655440002",
  "status": "pending",
  "targets_count": 3,
  "template": "create_vlan",
  "estimated_duration": "30-60 seconds",
  "track_url": "/api/v1/automation/jobs/770e8400-e29b-41d4-a716-446655440002"
}
```

#### Get Job Results
```http
GET /api/v1/automation/jobs/770e8400-e29b-41d4-a716-446655440002/results
```

**Response:**
```json
{
  "job_id": "770e8400-e29b-41d4-a716-446655440002",
  "status": "completed",
  "started_at": "2026-01-08T10:30:00Z",
  "completed_at": "2026-01-08T10:30:45Z",
  "duration_seconds": 45,
  "summary": {
    "total": 3,
    "success": 3,
    "failed": 0
  },
  "results": [
    {
      "device_id": "dev-001",
      "hostname": "sw-core-01",
      "status": "success",
      "duration_ms": 12500,
      "output": "VLAN 100 created successfully"
    },
    {
      "device_id": "dev-002",
      "hostname": "sw-core-02",
      "status": "success",
      "duration_ms": 11200,
      "output": "VLAN 100 created successfully"
    },
    {
      "device_id": "dev-003",
      "hostname": "sw-access-01",
      "status": "success",
      "duration_ms": 15800,
      "output": "VLAN 100 created successfully"
    }
  ]
}
```

---

## 5. Template Engine

### 5.1 Jinja2 Template Syntax
```jinja2
{# Template: create_vlan.j2 #}
{# Vendor: cisco #}

! Create VLAN {{ vlan_id }}
vlan {{ vlan_id }}
 name {{ vlan_name }}
{% if description %}
 description {{ description }}
{% endif %}
exit

{% if trunk_ports %}
! Configure trunk ports
{% for port in trunk_ports %}
interface {{ port }}
 switchport trunk allowed vlan add {{ vlan_id }}
exit
{% endfor %}
{% endif %}

! Verify
show vlan id {{ vlan_id }}
```

### 5.2 Built-in Template Functions
| Function | Deskripsi | Contoh |
| :--- | :--- | :--- |
| `ip_network()` | Parse CIDR | `{{ ip_network('10.0.0.0/24').netmask }}` |
| `mac_format()` | Format MAC | `{{ mac_format('aabbccddeeff', ':') }}` |
| `hash_password()` | Hash password | `{{ hash_password(secret, 'sha256') }}` |
| `timestamp()` | Current time | `{{ timestamp('%Y-%m-%d') }}` |
| `range()` | Number range | `{% for i in range(1, 48) %}` |

### 5.3 Template Library
| Category | Templates |
| :--- | :--- |
| **VLAN** | create_vlan, delete_vlan, modify_vlan |
| **Interface** | configure_port, shutdown_port, set_description |
| **Security** | configure_acl, port_security, 802.1x |
| **Routing** | static_route, ospf_config, bgp_neighbor |
| **Management** | backup_config, set_ntp, set_syslog |

---

## 6. Multi-Vendor Support

### 6.1 Supported Vendors & Protocols
| Vendor | SSH | Netconf | REST API | Notes |
| :--- | :---: | :---: | :---: | :--- |
| Cisco IOS/IOS-XE | ✅ | ✅ | ✅ | Full support |
| Cisco NX-OS | ✅ | ✅ | ✅ | Nexus switches |
| MikroTik RouterOS | ✅ | ❌ | ✅ | API preferred |
| Aruba/HPE | ✅ | ❌ | ✅ | AOS-CX, AOS-S |
| Juniper Junos | ✅ | ✅ | ❌ | Netconf preferred |
| Ubiquiti EdgeOS | ✅ | ❌ | ❌ | SSH only |
| Fortinet FortiOS | ✅ | ❌ | ✅ | REST API preferred |

### 6.2 Driver Architecture (Go Engine)
```go
// go_engine/internal/drivers/driver.go

type Driver interface {
    Connect(ctx context.Context, creds Credentials) error
    Execute(ctx context.Context, commands []string) (*Result, error)
    Disconnect() error
    Vendor() string
}

type SSHDriver struct {
    client *ssh.Client
    vendor string
    config SSHConfig
}

type RestDriver struct {
    httpClient *http.Client
    baseURL    string
    vendor     string
}

func NewDriver(deviceType string, protocol string) (Driver, error) {
    switch protocol {
    case "ssh":
        return NewSSHDriver(deviceType), nil
    case "netconf":
        return NewNetconfDriver(deviceType), nil
    case "rest":
        return NewRestDriver(deviceType), nil
    default:
        return nil, ErrUnsupportedProtocol
    }
}
```

---

## 7. Parallel Execution

### 7.1 Go Engine Worker Pool
```go
// go_engine/internal/executor/pool.go

type WorkerPool struct {
    workers    int
    jobQueue   chan Job
    results    chan Result
    wg         sync.WaitGroup
}

func (p *WorkerPool) Execute(ctx context.Context, jobs []Job) []Result {
    results := make([]Result, 0, len(jobs))
    
    // Start workers
    for i := 0; i < p.workers; i++ {
        p.wg.Add(1)
        go p.worker(ctx)
    }
    
    // Submit jobs
    go func() {
        for _, job := range jobs {
            p.jobQueue <- job
        }
        close(p.jobQueue)
    }()
    
    // Collect results
    go func() {
        p.wg.Wait()
        close(p.results)
    }()
    
    for result := range p.results {
        results = append(results, result)
    }
    
    return results
}
```

### 7.2 Execution Limits
| Parameter | Value | Configurable |
| :--- | :--- | :--- |
| Max parallel connections | 50 | Yes |
| Connection timeout | 30s | Yes |
| Command timeout | 120s | Yes |
| Retry attempts | 3 | Yes |
| Retry delay | 5s | Yes |

---

## 8. Scheduled Tasks

### 8.1 Cron Syntax
```yaml
# Contoh schedule
schedule:
  - "0 2 * * *"      # Setiap hari jam 2 pagi
  - "0 */4 * * *"    # Setiap 4 jam
  - "0 0 * * 0"      # Setiap Minggu tengah malam
  - "0 0 1 * *"      # Setiap tanggal 1
```

### 8.2 Common Scheduled Tasks
| Task | Schedule | Purpose |
| :--- | :--- | :--- |
| Config Backup | Daily 02:00 | Backup running-config |
| Compliance Check | Weekly | Verify against baseline |
| Certificate Renewal | Monthly | Update SSL certs |
| NTP Sync Verify | Daily 00:00 | Verify time sync |

---

## 9. Rollback & Recovery

### 9.1 Rollback Strategy
```
┌──────────────────────────────────────────────────────────┐
│                    Rollback Flow                          │
├──────────────────────────────────────────────────────────┤
│                                                           │
│   1. Pre-execution: Backup current config                 │
│      └─ Store in database with timestamp                  │
│                                                           │
│   2. Execute changes                                      │
│      └─ Monitor for errors                                │
│                                                           │
│   3. Post-execution validation                            │
│      ├─ If pass: Mark job complete                        │
│      └─ If fail: Trigger rollback                         │
│                                                           │
│   4. Rollback (if needed)                                 │
│      └─ Restore from backup config                        │
│                                                           │
└──────────────────────────────────────────────────────────┘
```

### 9.2 Manual Rollback API
```http
POST /api/v1/automation/jobs/{job_id}/rollback
```

---

## 10. Compliance & Auditing

### 10.1 Configuration Compliance
- Baseline templates untuk setiap device type
- Automatic diff detection
- Compliance score calculation
- Remediation recommendations

### 10.2 Audit Trail
Semua job di-log dengan detail:
- Who (user/system)
- What (template/commands)
- When (timestamp)
- Where (target devices)
- Result (success/fail/partial)

---

## 11. Security Considerations

### 11.1 Credential Management
- ✅ Credentials stored encrypted (AES-256)
- ✅ Vault integration supported
- ✅ Per-device credential override
- ✅ Credential rotation alerts

### 11.2 Access Control
- ✅ RBAC for templates and devices
- ✅ Approval workflow for production
- ✅ Dry-run mandatory untuk critical devices
- ✅ IP whitelist for execution sources

---

## 12. Referensi Terkait

- [[07_Network_Topology]] - Device inventory
- [[08_IPAM]] - IP management
- [[13_Observability]] - Execution logging
- [[04_Policy_Engine]] - Access policies
