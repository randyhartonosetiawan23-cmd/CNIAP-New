# Fitur: System Configuration (Konfigurasi Sistem)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/system/`, `app/domains/config/`  
> **Modul Frontend**: `src/features/settings/`

---

## 1. Overview

### 1.1 Tujuan Bisnis
System Configuration menyediakan antarmuka terpusat untuk mengelola seluruh pengaturan sistem CNIAP:
- **Global Settings**: Pengaturan yang berlaku untuk seluruh sistem
- **Feature Flags**: Toggle fitur on/off tanpa deployment
- **User Preferences**: Personalisasi per pengguna
- **System Health**: Monitoring kesehatan komponen sistem
- **Maintenance Mode**: Pengelolaan downtime terjadwal

### 1.2 Kapabilitas Utama
- ✅ Hierarchical configuration (global → tenant → user)
- ✅ Feature flags dengan gradual rollout
- ✅ Real-time config updates (no restart required)
- ✅ Configuration versioning & rollback
- ✅ Environment-specific overrides
- ✅ Encrypted secrets management
- ✅ Health check endpoints
- ✅ Maintenance mode scheduling

---

## 2. Arsitektur

### 2.1 Configuration Hierarchy
```
┌─────────────────────────────────────────────────────────────┐
│                  CONFIGURATION HIERARCHY                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   ┌───────────────────────────────────────────────────┐     │
│   │              ENVIRONMENT VARIABLES                 │     │
│   │         (Highest Priority - Immutable)             │     │
│   │   DATABASE_URL, SECRET_KEY, API_KEYS               │     │
│   └───────────────────────────────────────────────────┘     │
│                           ▼                                  │
│   ┌───────────────────────────────────────────────────┐     │
│   │              DATABASE CONFIG                       │     │
│   │           (Runtime Configurable)                   │     │
│   │   Feature flags, Global settings, Policies         │     │
│   └───────────────────────────────────────────────────┘     │
│                           ▼                                  │
│   ┌───────────────────────────────────────────────────┐     │
│   │              TENANT/ORG OVERRIDES                  │     │
│   │          (Multi-tenant Support)                    │     │
│   │   Branding, Limits, Custom policies                │     │
│   └───────────────────────────────────────────────────┘     │
│                           ▼                                  │
│   ┌───────────────────────────────────────────────────┐     │
│   │              USER PREFERENCES                      │     │
│   │          (Personal Settings)                       │     │
│   │   Theme, Language, Notifications, Dashboard        │     │
│   └───────────────────────────────────────────────────┘     │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 2.2 Configuration Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ Admin UI │    │ Config   │    │ Redis    │    │ Services │
│          │    │ Service  │    │ (Cache)  │    │          │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Update Config │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Store in DB   │               │
     │               │───────────────│               │
     │               │               │               │
     │               │ Invalidate    │               │
     │               │ Cache         │               │
     │               │──────────────>│               │
     │               │               │               │
     │               │ Publish Event │               │
     │               │───────────────────────────────>│
     │               │               │               │
     │               │               │               │ Reload
     │               │               │               │ Config
```

---

## 3. Model Data

### 3.1 Entity Relationship
```mermaid
erDiagram
    SystemConfig ||--o{ ConfigHistory : "has"
    SystemConfig ||--o{ TenantConfig : "overridden_by"
    FeatureFlag ||--o{ FlagOverride : "has"
    User ||--o{ UserPreference : "has"
    
    SystemConfig {
        uuid id PK
        string key UK
        string category
        jsonb value
        string description
        enum value_type
        boolean is_secret
        datetime updated_at
        uuid updated_by FK
    }
    
    FeatureFlag {
        uuid id PK
        string key UK
        string name
        string description
        boolean is_enabled
        int rollout_percentage
        jsonb conditions
        datetime starts_at
        datetime ends_at
    }
    
    UserPreference {
        uuid id PK
        uuid user_id FK
        string key
        jsonb value
        datetime updated_at
    }
    
    ConfigHistory {
        uuid id PK
        uuid config_id FK
        jsonb old_value
        jsonb new_value
        uuid changed_by FK
        datetime changed_at
        string reason
    }
```

### 3.2 Tabel Database

#### `system_configs`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `key` | VARCHAR(100) | UNIQUE, NOT NULL | Config key (dot notation) |
| `category` | VARCHAR(50) | NOT NULL | Kategori (auth, network, ui, etc) |
| `value` | JSONB | NOT NULL | Config value |
| `value_type` | ENUM | NOT NULL | string/number/boolean/json |
| `description` | TEXT | | Deskripsi pengaturan |
| `is_secret` | BOOLEAN | DEFAULT false | Encrypted storage |
| `is_readonly` | BOOLEAN | DEFAULT false | Cannot be changed via UI |
| `updated_at` | TIMESTAMPTZ | | Last update time |
| `updated_by` | UUID | FK → users | Who updated |

#### `feature_flags`
| Kolom | Tipe | Constraint | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | UUID | PK | Primary key |
| `key` | VARCHAR(100) | UNIQUE, NOT NULL | Flag identifier |
| `name` | VARCHAR(200) | NOT NULL | Human-readable name |
| `description` | TEXT | | Deskripsi fitur |
| `is_enabled` | BOOLEAN | DEFAULT false | Global enable/disable |
| `rollout_percentage` | INTEGER | DEFAULT 100 | Gradual rollout (0-100) |
| `conditions` | JSONB | | Conditional rules (user, role, etc) |
| `starts_at` | TIMESTAMPTZ | | Scheduled enable time |
| `ends_at` | TIMESTAMPTZ | | Scheduled disable time |

---

## 4. API Endpoints

### 4.1 System Configuration
```
GET    /api/v1/system/config                    # List all configs
GET    /api/v1/system/config/{key}              # Get specific config
PUT    /api/v1/system/config/{key}              # Update config
GET    /api/v1/system/config/{key}/history      # Get change history
POST   /api/v1/system/config/{key}/rollback     # Rollback to previous
GET    /api/v1/system/config/export             # Export all configs
POST   /api/v1/system/config/import             # Import configs
```

### 4.2 Feature Flags
```
GET    /api/v1/system/features                  # List all flags
GET    /api/v1/system/features/{key}            # Get flag status
PUT    /api/v1/system/features/{key}            # Update flag
POST   /api/v1/system/features/{key}/toggle     # Toggle on/off
GET    /api/v1/system/features/check            # Check flags for current user
```

### 4.3 User Preferences
```
GET    /api/v1/users/me/preferences             # Get my preferences
PUT    /api/v1/users/me/preferences             # Update preferences
PUT    /api/v1/users/me/preferences/{key}       # Update specific
DELETE /api/v1/users/me/preferences/{key}       # Reset to default
```

### 4.4 System Health
```
GET    /api/v1/system/health                    # Overall health
GET    /api/v1/system/health/components         # Component status
GET    /api/v1/system/info                      # System information
GET    /api/v1/system/stats                     # System statistics
```

### 4.5 Maintenance Mode
```
GET    /api/v1/system/maintenance               # Get maintenance status
POST   /api/v1/system/maintenance/enable        # Enable maintenance
POST   /api/v1/system/maintenance/disable       # Disable maintenance
POST   /api/v1/system/maintenance/schedule      # Schedule maintenance
```

### 4.6 Contoh Request/Response

#### Update Configuration
```http
PUT /api/v1/system/config/auth.session_timeout
Content-Type: application/json

{
  "value": 3600,
  "reason": "Increased session timeout per security review"
}
```

**Response (200 OK):**
```json
{
  "key": "auth.session_timeout",
  "category": "auth",
  "value": 3600,
  "previous_value": 1800,
  "value_type": "number",
  "description": "Session timeout in seconds",
  "updated_at": "2026-01-08T10:30:00Z",
  "updated_by": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "username": "admin"
  }
}
```

#### Check Feature Flags
```http
GET /api/v1/system/features/check
```

**Response:**
```json
{
  "flags": {
    "new_dashboard": true,
    "ai_recommendations": true,
    "beta_network_map": false,
    "dark_mode_v2": true
  },
  "evaluated_for": {
    "user_id": "user-123",
    "roles": ["admin"],
    "department": "IT"
  }
}
```

---

## 5. Configuration Categories

### 5.1 Authentication & Security
| Key | Type | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `auth.session_timeout` | number | 3600 | Session timeout (seconds) |
| `auth.max_login_attempts` | number | 5 | Before lockout |
| `auth.lockout_duration` | number | 900 | Lockout time (seconds) |
| `auth.password_min_length` | number | 12 | Minimum password length |
| `auth.mfa_required` | boolean | false | Enforce MFA |
| `auth.jwt_expiry` | number | 86400 | JWT token expiry |

### 5.2 Network Settings
| Key | Type | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `network.snmp_community` | string | "public" | Default SNMP community |
| `network.discovery_interval` | number | 3600 | Auto-discovery interval |
| `network.ping_timeout` | number | 5 | Ping timeout (seconds) |
| `network.ssh_timeout` | number | 30 | SSH connection timeout |

### 5.3 UI & Branding
| Key | Type | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `ui.app_name` | string | "CNIAP" | Application name |
| `ui.logo_url` | string | "/logo.png" | Logo URL |
| `ui.primary_color` | string | "#1a365d" | Primary theme color |
| `ui.default_language` | string | "id" | Default language |
| `ui.date_format` | string | "DD/MM/YYYY" | Date display format |

### 5.4 Notification Settings
| Key | Type | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `notify.email_enabled` | boolean | true | Enable email notifications |
| `notify.slack_webhook` | string | "" | Slack webhook URL |
| `notify.sms_enabled` | boolean | false | Enable SMS |
| `notify.digest_frequency` | string | "daily" | Email digest frequency |

---

## 6. Feature Flags

### 6.1 Flag Types
| Type | Description | Use Case |
| :--- | :--- | :--- |
| **Release** | New feature toggle | Launch new dashboard |
| **Experiment** | A/B testing | Test new algorithm |
| **Ops** | Operational toggle | Kill switch for services |
| **Permission** | Access control | Beta access for select users |

### 6.2 Rollout Strategies
```
┌─────────────────────────────────────────────────────────────┐
│                    ROLLOUT STRATEGIES                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   1. Percentage Rollout                                      │
│      ├─ 10% → 25% → 50% → 100%                              │
│      └─ Based on user_id hash                               │
│                                                              │
│   2. User Targeting                                          │
│      ├─ Specific user IDs                                   │
│      ├─ Roles (admin, staff, student)                       │
│      └─ Departments                                         │
│                                                              │
│   3. Time-based                                              │
│      ├─ starts_at / ends_at                                 │
│      └─ Business hours only                                 │
│                                                              │
│   4. Environment                                             │
│      ├─ development / staging / production                  │
│      └─ Tenant-specific                                     │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 6.3 Implementation
```python
# backend/app/core/feature_flags.py

class FeatureFlagService:
    def __init__(self, cache: Redis, db: AsyncSession):
        self.cache = cache
        self.db = db
    
    async def is_enabled(
        self, 
        flag_key: str, 
        user: Optional[User] = None
    ) -> bool:
        """Check if feature flag is enabled for user."""
        flag = await self._get_flag(flag_key)
        
        if not flag or not flag.is_enabled:
            return False
        
        # Check time-based conditions
        now = datetime.utcnow()
        if flag.starts_at and now < flag.starts_at:
            return False
        if flag.ends_at and now > flag.ends_at:
            return False
        
        # Check user targeting
        if user and flag.conditions:
            if not self._evaluate_conditions(flag.conditions, user):
                return False
        
        # Check rollout percentage
        if flag.rollout_percentage < 100:
            if not user:
                return False
            user_hash = hash(str(user.id)) % 100
            if user_hash >= flag.rollout_percentage:
                return False
        
        return True
    
    def _evaluate_conditions(
        self, 
        conditions: dict, 
        user: User
    ) -> bool:
        """Evaluate targeting conditions."""
        # Check user IDs
        if "user_ids" in conditions:
            if str(user.id) in conditions["user_ids"]:
                return True
        
        # Check roles
        if "roles" in conditions:
            user_roles = {r.name for r in user.roles}
            if user_roles & set(conditions["roles"]):
                return True
        
        # Check departments
        if "departments" in conditions:
            if user.department in conditions["departments"]:
                return True
        
        return False
```

---

## 7. User Preferences

### 7.1 Available Preferences
| Key | Type | Default | Deskripsi |
| :--- | :--- | :--- | :--- |
| `theme` | string | "light" | UI theme (light/dark/auto) |
| `language` | string | "id" | Preferred language |
| `timezone` | string | "Asia/Jakarta" | User timezone |
| `date_format` | string | "DD/MM/YYYY" | Date display format |
| `notifications.email` | boolean | true | Email notifications |
| `notifications.push` | boolean | true | Push notifications |
| `dashboard.layout` | json | {...} | Dashboard widget layout |
| `table.page_size` | number | 25 | Default table rows |

### 7.2 Preference Sync
```
Frontend (localStorage) ←→ Backend (database) ←→ Redis (cache)
```

---

## 8. System Health

### 8.1 Health Check Response
```json
{
  "status": "healthy",
  "timestamp": "2026-01-08T10:30:00Z",
  "version": "2.2.0",
  "uptime_seconds": 864000,
  "components": {
    "database": {
      "status": "healthy",
      "latency_ms": 2,
      "connections": 15
    },
    "redis": {
      "status": "healthy",
      "latency_ms": 1,
      "memory_used_mb": 256
    },
    "rabbitmq": {
      "status": "healthy",
      "queues": 5,
      "messages_pending": 12
    },
    "go_engine": {
      "status": "healthy",
      "workers": 8
    },
    "rust_engine": {
      "status": "healthy",
      "flows_per_second": 50000
    }
  }
}
```

### 8.2 System Statistics
```json
{
  "users": {
    "total": 5420,
    "active_today": 1250,
    "active_sessions": 342
  },
  "devices": {
    "total": 850,
    "online": 823,
    "offline": 27
  },
  "network": {
    "subnets": 45,
    "ips_allocated": 12500,
    "bandwidth_gbps": 8.5
  },
  "jobs": {
    "pending": 5,
    "running": 2,
    "completed_today": 156
  }
}
```

---

## 9. Maintenance Mode

### 9.1 Maintenance Features
- Scheduled maintenance windows
- Custom maintenance page
- Whitelist IPs (admin access during maintenance)
- Automated enable/disable
- User notifications before maintenance

### 9.2 Maintenance Configuration
```json
{
  "maintenance": {
    "enabled": false,
    "message": "System sedang dalam pemeliharaan terjadwal. Silakan coba lagi dalam 30 menit.",
    "expected_end": "2026-01-08T12:00:00Z",
    "whitelist_ips": ["10.0.0.0/8"],
    "whitelist_roles": ["super_admin"],
    "show_countdown": true
  }
}
```

---

## 10. Configuration Versioning

### 10.1 Version History
```
┌─────────┬─────────────────┬──────────────┬──────────────────┐
│ Version │ Changed By      │ Changed At   │ Changes          │
├─────────┼─────────────────┼──────────────┼──────────────────┤
│ v5      │ admin           │ 2026-01-08   │ session_timeout  │
│ v4      │ system          │ 2026-01-05   │ Auto-adjustment  │
│ v3      │ john.doe        │ 2026-01-02   │ mfa_required     │
│ v2      │ admin           │ 2026-12-28   │ Initial config   │
│ v1      │ system          │ 2026-12-20   │ Defaults         │
└─────────┴─────────────────┴──────────────┴──────────────────┘
```

### 10.2 Rollback Capability
```http
POST /api/v1/system/config/auth.session_timeout/rollback
Content-Type: application/json

{
  "target_version": 4,
  "reason": "Reverting due to user complaints"
}
```

---

## 11. Security Considerations

### 11.1 Secret Management
- ✅ Secrets encrypted at rest (AES-256)
- ✅ Secrets not returned in API responses
- ✅ Audit log for secret access
- ✅ Environment variable override for sensitive configs

### 11.2 Access Control
- ✅ RBAC for configuration changes
- ✅ Approval workflow for critical configs
- ✅ Read-only configs for system values
- ✅ Change reason required

### 11.3 Audit Trail
```json
{
  "audit_log": {
    "action": "config.update",
    "key": "auth.session_timeout",
    "old_value": 1800,
    "new_value": 3600,
    "user_id": "admin-001",
    "ip_address": "10.0.1.50",
    "timestamp": "2026-01-08T10:30:00Z",
    "reason": "Increased per security review"
  }
}
```

---

## 12. Referensi Terkait

- [[02_Authentication_System]] - Auth configuration
- [[04_Policy_Engine]] - Policy settings
- [[13_Observability]] - Health monitoring
- [[16_Security_Features]] - Security settings
