# Fitur: Policy Engine (Mesin Kebijakan)

> **Versi Dokumen**: 1.0.0 | **Pembaruan Terakhir**: Januari 2026
> **Modul Backend**: `app/domains/policy/`
> **Status**: Production Ready

---

## 1. Overview

### 1.1 Tujuan Bisnis
Policy Engine adalah otak pengambilan keputusan CNIAP yang menentukan aturan akses, pembatasan bandwidth, dan kendali jaringan berdasarkan berbagai kondisi.

### 1.2 Kapabilitas Utama
- ✅ Network Access Policy (siapa boleh akses apa)
- ✅ Bandwidth Policy (pembatasan kecepatan per user/group)
- ✅ Time-based Policy (akses berdasarkan jadwal)
- ✅ Location-based Policy (akses berdasarkan subnet/VLAN)
- ✅ Device Policy (pembatasan per device type)
- ✅ Policy Priority & Conflict Resolution
- ✅ Policy Audit Trail

---

## 2. Arsitektur

### 2.1 Diagram Policy Engine
```
┌─────────────────────────────────────────────────────────────────┐
│                      POLICY DOMAIN                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │ Policy API   │───▶│PolicyService │───▶│PolicyEngine  │       │
│  │/api/policies │    │              │    │(Evaluator)   │       │
│  └──────────────┘    └──────────────┘    └──────┬───────┘       │
│                                                  │               │
│                           ┌──────────────────────┼──────────┐   │
│                           ▼                      ▼          ▼   │
│                    ┌────────────┐    ┌────────────┐ ┌─────────┐ │
│                    │ Access     │    │ Bandwidth  │ │ Time    │ │
│                    │ Policies   │    │ Policies   │ │ Policies│ │
│                    └────────────┘    └────────────┘ └─────────┘ │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
                              │
                              ▼
              ┌───────────────────────────────┐
              │         Enforcement            │
              │  ┌─────────┐  ┌─────────────┐ │
              │  │FreeRADIUS│  │ Firewall    │ │
              │  │(via SQL) │  │ (via API)   │ │
              │  └─────────┘  └─────────────┘ │
              └───────────────────────────────┘
```

### 2.2 Komponen
| Komponen | Lokasi | Fungsi |
| :--- | :--- | :--- |
| **Policy Model** | `policy/models/policy.py` | Entity policy |
| **PolicyRule Model** | `policy/models/policy_rule.py` | Aturan dalam policy |
| **PolicyCondition** | `policy/models/condition.py` | Kondisi match |
| **PolicyAction** | `policy/models/action.py` | Aksi yang diambil |
| **PolicyEngine** | `policy/services/engine.py` | Evaluator utama |
| **PolicyEnforcer** | `policy/services/enforcer.py` | Penerapan ke sistem |

---

## 3. Model Data

### 3.1 Struktur Policy
```mermaid
erDiagram
    policies ||--o{ policy_rules : "contains"
    policy_rules ||--o{ policy_conditions : "has"
    policy_rules ||--o{ policy_actions : "triggers"
    policies }o--o{ policy_targets : "applies to"

    policies {
        int id PK
        string name UK
        string description
        int priority "Lower = Higher priority"
        boolean is_active
        datetime valid_from
        datetime valid_until
    }

    policy_rules {
        int id PK
        int policy_id FK
        string name
        int order "Execution order"
        string match_type "all, any"
    }

    policy_conditions {
        int id PK
        int rule_id FK
        string field "e.g., user.group, device.mac"
        string operator "eq, ne, in, contains"
        string value
    }

    policy_actions {
        int id PK
        int rule_id FK
        string action_type "allow, deny, rate_limit, redirect"
        jsonb parameters "e.g., {download: 10, upload: 5}"
    }

    policy_targets {
        int id PK
        int policy_id FK
        string target_type "user, group, subnet, nas"
        string target_id
    }
```

### 3.2 Tipe Kondisi
| Field | Operator | Contoh |
| :--- | :--- | :--- |
| `user.role` | `eq`, `in` | `["student", "staff"]` |
| `user.department` | `eq` | `"IT"` |
| `device.mac` | `eq`, `starts_with` | `"AA:BB:CC:*"` |
| `device.type` | `in` | `["laptop", "phone"]` |
| `time.hour` | `between` | `[8, 17]` |
| `time.day` | `in` | `["monday", "friday"]` |
| `network.vlan` | `eq` | `100` |
| `network.subnet` | `in` | `["10.0.1.0/24"]` |

### 3.3 Tipe Aksi
| Action Type | Parameters | Deskripsi |
| :--- | :--- | :--- |
| `allow` | - | Izinkan akses |
| `deny` | `{ reason: string }` | Tolak akses |
| `rate_limit` | `{ download_mbps, upload_mbps }` | Batasi bandwidth |
| `redirect` | `{ url: string }` | Redirect ke URL |
| `assign_vlan` | `{ vlan_id: int }` | Assign ke VLAN |
| `set_session_timeout` | `{ seconds: int }` | Set timeout |

---

## 4. API Endpoints

### 4.1 Policy Management
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/policies` | `policy:read` | List all policies |
| `POST` | `/api/v1/policies` | `policy:create` | Create policy |
| `GET` | `/api/v1/policies/{id}` | `policy:read` | Get policy detail |
| `PUT` | `/api/v1/policies/{id}` | `policy:update` | Update policy |
| `DELETE` | `/api/v1/policies/{id}` | `policy:delete` | Delete policy |
| `POST` | `/api/v1/policies/{id}/activate` | `policy:manage` | Activate policy |
| `POST` | `/api/v1/policies/{id}/deactivate` | `policy:manage` | Deactivate policy |

### 4.2 Policy Evaluation
| Method | Endpoint | Permission | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/policies/evaluate` | `policy:evaluate` | Test policy evaluation |
| `GET` | `/api/v1/policies/effective/{username}` | `policy:read` | Get effective policy for user |

### 4.3 Request Example

**Create Bandwidth Policy**
```json
{
  "name": "Student Bandwidth Limit",
  "description": "Limit mahasiswa ke 10Mbps pada jam kuliah",
  "priority": 100,
  "is_active": true,
  "rules": [
    {
      "name": "Match students during class hours",
      "match_type": "all",
      "conditions": [
        { "field": "user.role", "operator": "eq", "value": "student" },
        { "field": "time.hour", "operator": "between", "value": [8, 17] },
        { "field": "time.day", "operator": "in", "value": ["monday", "tuesday", "wednesday", "thursday", "friday"] }
      ],
      "actions": [
        { 
          "action_type": "rate_limit", 
          "parameters": { "download_mbps": 10, "upload_mbps": 5 } 
        }
      ]
    }
  ],
  "targets": [
    { "target_type": "group", "target_id": "students" }
  ]
}
```

---

## 5. Alur Kerja (Workflow)

### 5.1 Policy Evaluation Flow
```mermaid
sequenceDiagram
    participant NAS as Switch/AP
    participant RAD as FreeRADIUS
    participant Engine as PolicyEngine
    participant DB as PostgreSQL

    NAS->>RAD: Access-Request (username)
    RAD->>Engine: Evaluate policies for user
    Engine->>DB: Get all active policies
    DB-->>Engine: Policies list
    
    loop For each policy (by priority)
        Engine->>Engine: Match conditions
        alt Conditions match
            Engine->>Engine: Collect actions
        end
    end
    
    Engine-->>RAD: Computed RADIUS attributes
    RAD-->>NAS: Access-Accept + Attributes
```

### 5.2 Priority & Conflict Resolution
```
Policy Priority: Lower number = Higher priority

Example:
1. Policy "Block Blacklisted MACs" (priority: 10)
   - Action: DENY
   
2. Policy "VIP Unlimited Access" (priority: 50)
   - Action: ALLOW, no rate limit
   
3. Policy "Default Student Policy" (priority: 100)
   - Action: rate_limit 10Mbps

Resolution:
- If user matches multiple policies, highest priority wins
- If same priority, most specific match wins
- DENY always takes precedence over ALLOW at same level
```

---

## 6. Integrasi dengan Modul Lain

| Modul | Tipe Integrasi | Deskripsi |
| :--- | :--- | :--- |
| **RADIUS** | Attribute Generation | Policy menghasilkan RADIUS reply attributes |
| **Identity** | Condition Source | User attributes digunakan sebagai kondisi |
| **Topology** | Location Matching | Subnet/VLAN info untuk location policy |
| **Billing** | Quota Enforcement | Policy menegakkan quota dari voucher |
| **Automation** | Policy Sync | Auto-push policy ke perangkat jaringan |

---

## 7. Konfigurasi

### 7.1 Environment Variables
```env
# Policy Engine
POLICY_CACHE_TTL_SECONDS=300
POLICY_EVALUATION_TIMEOUT_MS=100

# Default Actions
DEFAULT_BANDWIDTH_DOWNLOAD_MBPS=50
DEFAULT_BANDWIDTH_UPLOAD_MBPS=25
DEFAULT_SESSION_TIMEOUT_SECONDS=28800
```

---

## 8. Troubleshooting

| Masalah | Penyebab | Solusi |
| :--- | :--- | :--- |
| Policy tidak berlaku | Policy tidak aktif atau expired | Cek field `is_active`, `valid_from`, `valid_until` |
| User dapat akses padahal seharusnya diblokir | Ada policy dengan priority lebih tinggi mengizinkan | Review semua policy yang match user |
| Bandwidth limit tidak sesuai | Kondisi waktu tidak match | Verifikasi timezone server |
| Policy evaluation lambat | Terlalu banyak policy aktif | Kurangi policy atau optimasi kondisi |
