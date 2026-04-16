# detailed_codebase_analysis.md

**Date:** 2025-12-06
**Scope:** `backend/app/models/`
**Purpose:** Comprehensive analysis of Models, Relationships, and Schema Coverage.

---

## 1. `backend/app/models/analytics.py`
**Domain:** Analytics & Telemetry
**Status:** ✅ Complete, MVP Ready

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `UserSessionEvent` | `analytics_user_session_events` | Time-series log of user sessions (Login/Logout/Update). |

### Relationships
*None (Standalone Event Log)*.
*   **Note:** References `username` and `nas_ip` loosely (Loose Coupling) for high-performance writing. No strict Foreign Key constraints to `radcheck` or `nas` to avoid locking.

### Schema Coverage
*   **File:** `backend/app/schemas/analytics.py`
*   **Status:** ✅ **Complete**
*   **Exports:** `UserSessionEventPublic`, `UsageBySiteResponse`, `UsageTrendResponse`.

---

## 2. `backend/app/models/auth_types.py`
**Domain:** Shared Enums
**Status:** ✅ Complete

### Content
*   **Enums:** `AdminRole` (Legacy), `Permission` (Granular Scopes).
*   **Usage:** Imported by `role.py` and `user.py` for RBAC.

---

## 3. `backend/app/models/automation.py`
**Domain:** Network Automation & Configuration Management
**Status:** ✅ Complete

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `ConfigTemplate` | `config_templates` | Jinja2 templates for network config. |
| `ConfigTemplateVersion` | `config_template_versions` | Version history for templates. |
| `ConfigDeployment` | `config_deployments` | Audit log of config pushes to NAS. |
| `ConfigBackup` | `config_backups` | Backup storage for running-config. |

### Relationships
| Source | Target | Type | Field | FK | Back Populates |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ConfigTemplate` | `ConfigDeployment` | 1-to-Many | `deployments` | `template_id` | `template` |
| `ConfigTemplate` | `ConfigTemplateVersion` | 1-to-Many | `versions` | `template_id` | `template` |
| `ConfigDeployment` | `ConfigTemplate` | Many-to-1 | `template` | `template_id` | `deployments` |
| `ConfigDeployment` | `Nas` | Many-to-1 | `target_nas` | `target_nas_id` | *(None defined in Nas yet)* |
| `ConfigBackup` | `Nas` | Many-to-1 | `nas` | `nas_id` | *(None defined in Nas yet)* |

### Schema Coverage
*   **File:** `backend/app/schemas/automation.py`
*   **Status:** ✅ **Complete**

---

## 4. `backend/app/models/billing.py`
**Domain:** Commerce & Internet Plans
**Status:** ✅ Complete Logic, Partial API

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `BandwidthProfile` | `bandwidth_profiles` | QoS presets (Upload/Download limits). |
| `InternetPlan` | `internet_plans` | Sellable product (Profile + Constraints + Price). |
| `VoucherBatch` | `voucher_batches` | Audit group for generating vouchers. |
| `Voucher` | `vouchers` | Individual access ticket. |

### Relationships
| Source | Target | Type | Field | FK | Back Populates |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `BandwidthProfile` | `InternetPlan` | 1-to-Many | `plans` | (In Plan) | `bandwidth_profile` |
| `InternetPlan` | `BandwidthProfile` | Many-to-1 | `bandwidth_profile` | `bandwidth_profile_id` | `plans` |
| `InternetPlan` | `Voucher` | 1-to-Many | `vouchers` | (In Voucher) | `plan` |
| `Voucher` | `InternetPlan` | Many-to-1 | `plan` | `plan_id` | `vouchers` |
| `VoucherBatch` | `Voucher` | 1-to-Many | `vouchers` | (In Voucher) | `batch` |
| `Voucher` | `VoucherBatch` | Many-to-1 | `batch` | `batch_id` | `vouchers` |

### Schema Coverage
*   **File:** `backend/app/schemas/billing.py`
*   **Status:** ✅ **Complete**

---

## 5. `backend/app/models/ipam.py`
**Domain:** IP Address Management
**Status:** ✅ Complete Models, 🔴 **Missing Schemas**

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `Vlan` | `ipam_vlans` | L2 Segments (ID 1-4094). |
| `Subnet` | `ipam_subnets` | L3 CIDR Blocks. |

### Relationships
| Source | Target | Type | Field | FK | Back Populates |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Vlan` | `Site` | Many-to-1 | `site` | `site_id` | `vlans` |
| `Vlan` | `Subnet` | 1-to-Many | `subnets` | (In Subnet) | `vlan` |
| `Subnet` | `Vlan` | Many-to-1 | `vlan` | `vlan_id` | `subnets` |
| `Subnet` | `Site` | Many-to-1 | `site` | `site_id` | `subnets` |

### Schema Coverage
*   **File:** `backend/app/schemas/ipam.py` (**MISSING**) 🔴
*   **Status:** Schemas needed for API implementation.

---

## 6. `backend/app/models/payment.py`
**Domain:** Financial Transactions
**Status:** ✅ Complete Models, 🔴 **Missing Schemas**

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `PaymentMethod` | `payment_methods` | Config for Gateways (Midtrans, Xendit). |
| `PaymentTransaction` | `payment_transactions` | Ledger of all incoming payments. |

### Relationships
*None explicit*. Linked logically via `payment_method_code` and User's `username`.

### Schema Coverage
*   **File:** `backend/app/schemas/payment.py` (**MISSING**) 🔴
*   **Status:** Critical gap for Commerce module.

---

## 7. `backend/app/models/policy.py`
**Domain:** Policy Engine (Zero Trust)
**Status:** ✅ Complete

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `PolicyRule` | `policy_rules` | JSON-based logic rules for dynamic authorization. |

### Relationships
*Standalone Logic Engine*. Uses `conditions` and `actions` JSONB fields to define logic.

### Schema Coverage
*   **File:** `backend/app/schemas/policy.py`
*   **Status:** ✅ **Complete** (Strict Pydantic validation for JSONB fields).

---

## 8. `backend/app/models/radius.py`
**Domain:** Core Network Authentication (Radius)
**Status:** ✅ Robust

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `RadCheck` | `radcheck` | User credentials (FreeRADIUS compatible). |
| `RadReply` | `radreply` | User return attributes. |
| `RadiusProfile` | `radius_profiles` | High-level NMS Groups. |
| `RadiusProfileAttribute` | `radius_profile_attributes` | Attributes for profiles. |
| `Nas` | `nas` | Network Access Servers (Routers/APs). |
| `NetworkEndpoint` | `network_endpoints` | IoT/Bypass Devices (MAC Auth). |
| `RadAcct` | `radacct` | Accounting logs. |

### Relationships
| Source | Target | Type | Field | FK | Back Populates |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `RadiusProfile` | `RadiusProfileAttribute`| 1-to-Many | `attributes` | (In Attr) | `profile` |
| `RadiusProfileAttribute`| `RadiusProfile` | Many-to-1 | `profile` | `profile_id` | `attributes` |
| `Nas` | `Site` | Many-to-1 | `site` | `site_id` | `devices` |
| `Nas` | `Rack` | Many-to-1 | `rack` | `rack_id` | `devices` |
| `Nas` | `NetworkEndpoint` | 1-to-Many | `endpoints` | (In Endpoint)| `nas` |
| `NetworkEndpoint` | `Nas` | Many-to-1 | `nas` | `nas_id` | `endpoints` |
| `NetworkEndpoint` | `Site` | Many-to-1 | `site` | `site_id` | `endpoints` |

### Schema Coverage
*   **File:** `backend/app/schemas/radius_*.py`, `nas.py`, `endpoint.py`
*   **Status:** ✅ **Complete**, but API endpoints are missing for Users.

---

## 9. `backend/app/models/topology.py`
**Domain:** Physical Infrastructure
**Status:** ✅ Complete

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `Site` | `sites` | Buildings / Campuses. |
| `Room` | `rooms` | Specific rooms/floors. |
| `Rack` | `racks` | Server racks. |

### Relationships
| Source | Target | Type | Field | FK | Back Populates |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Site` | `Room` | 1-to-Many | `rooms` | (In Room) | `site` |
| `Site` | `Nas` | 1-to-Many | `devices` | (In Nas) | `site` |
| `Site` | `NetworkEndpoint` | 1-to-Many | `endpoints` | (In Endpoint)| `site` |
| `Site` | `Subnet` | 1-to-Many | `subnets` | (In Subnet)| `site` |
| `Site` | `Vlan` | 1-to-Many | `vlans` | (In Vlan) | `site` |
| `Room` | `Site` | Many-to-1 | `site` | `site_id` | `rooms` |
| `Room` | `Rack` | 1-to-Many | `racks` | (In Rack) | `room` |
| `Rack` | `Room` | Many-to-1 | `room` | `room_id` | `racks` |
| `Rack` | `Nas` | 1-to-Many | `devices` | (In Nas) | `rack` |

### Schema Coverage
*   **File:** `backend/app/schemas/topology_*.py`
*   **Status:** ✅ **Complete**

---

## 10. `backend/app/models/user.py` & `role.py`
**Domain:** Identity & Access Management (IAM)
**Status:** ✅ Complete

### Models
| Class Name | Table Name | Description |
| :--- | :--- | :--- |
| `AdminUser` | `admin_users` | Backend Administrators. |
| `Role` | `roles` | Dynamic RBAC Roles. |

### Relationships
| Source | Target | Type | Field | FK | Back Populates |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AdminUser` | `Role` | Many-to-1 | `role_obj` | `role_id` | `users` |
| `Role` | `AdminUser` | 1-to-Many | `users` | (In User) | `role_obj` |

### Schema Coverage
*   **File:** `backend/app/schemas/user.py`, `backend/app/schemas/role.py`
*   **Status:** ✅ **Complete**
