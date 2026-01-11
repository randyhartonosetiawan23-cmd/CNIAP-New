# 🔌 API Endpoints - REST API Reference

## 1. Base URL & Versioning

```
Base URL: http://localhost:8000/api/v1
Version: v1
Format: JSON
Auth: JWT Bearer Token
```

---

## 2. Authentication Endpoints

### Router: `/api/v1/auth`

| Method | Endpoint            | Description       | Auth     |
| ------ | ------------------- | ----------------- | -------- |
| POST   | `/auth/login`       | User login        | Public   |
| POST   | `/auth/logout`      | User logout       | Required |
| POST   | `/auth/refresh`     | Refresh token     | Required |
| GET    | `/auth/me`          | Current user info | Required |
| POST   | `/auth/mfa/setup`   | Setup MFA         | Required |
| POST   | `/auth/mfa/verify`  | Verify MFA code   | Required |
| POST   | `/auth/mfa/disable` | Disable MFA       | Required |

### Request/Response Examples

#### Login

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "username": "admin",
  "password": "secure_password"
}
```

```json
// Response 200 OK
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "refresh_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "token_type": "bearer",
  "expires_in": 1800,
  "user": {
    "id": 1,
    "username": "admin",
    "email": "admin@politala.ac.id",
    "role": "admin",
    "permissions": ["users.read", "users.write", "radius.manage"]
  }
}
```

#### Get Current User

```http
GET /api/v1/auth/me
Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...
```

```json
// Response 200 OK
{
  "id": 1,
  "username": "admin",
  "email": "admin@politala.ac.id",
  "full_name": "Admin User",
  "role": "admin",
  "mfa_enabled": true,
  "permissions": ["users.read", "users.write", "radius.manage"]
}
```

---

## 3. User Management Endpoints

### Router: `/api/v1/users`

| Method | Endpoint                     | Description         | Permission     |
| ------ | ---------------------------- | ------------------- | -------------- |
| GET    | `/users`                     | List users          | `users.read`   |
| GET    | `/users/{id}`                | Get user by ID      | `users.read`   |
| POST   | `/users`                     | Create user         | `users.write`  |
| PUT    | `/users/{id}`                | Update user         | `users.write`  |
| DELETE | `/users/{id}`                | Delete user         | `users.delete` |
| POST   | `/users/{id}/lock`           | Lock user account   | `users.manage` |
| POST   | `/users/{id}/unlock`         | Unlock user account | `users.manage` |
| POST   | `/users/{id}/reset-password` | Reset password      | `users.manage` |

### Request/Response Examples

#### List Users (Paginated)

```http
GET /api/v1/users?skip=0&limit=20&search=john
Authorization: Bearer {token}
```

```json
// Response 200 OK
{
  "items": [
    {
      "id": 1,
      "username": "john.doe",
      "email": "john@politala.ac.id",
      "full_name": "John Doe",
      "role": "operator",
      "is_active": true,
      "created_at": "2025-01-15T10:30:00Z"
    }
  ],
  "total": 1,
  "page": 1,
  "size": 20
}
```

#### Create User

```http
POST /api/v1/users
Authorization: Bearer {token}
Content-Type: application/json

{
  "username": "jane.smith",
  "email": "jane@politala.ac.id",
  "password": "SecurePass123!",
  "full_name": "Jane Smith",
  "role": "operator"
}
```

---

## 4. RADIUS Endpoints

### Router: `/api/v1/radius`

| Method                     | Endpoint                           | Description              | Permission      |
| -------------------------- | ---------------------------------- | ------------------------ | --------------- |
| **NAS Management**         |
| GET                        | `/radius/nas`                      | List NAS devices         | `radius.read`   |
| GET                        | `/radius/nas/{id}`                 | Get NAS by ID            | `radius.read`   |
| POST                       | `/radius/nas`                      | Create NAS               | `radius.write`  |
| PUT                        | `/radius/nas/{id}`                 | Update NAS               | `radius.write`  |
| DELETE                     | `/radius/nas/{id}`                 | Delete NAS               | `radius.delete` |
| **RADIUS Users**           |
| GET                        | `/radius/users`                    | List RADIUS users        | `radius.read`   |
| GET                        | `/radius/users/{username}`         | Get user                 | `radius.read`   |
| POST                       | `/radius/users`                    | Create user              | `radius.write`  |
| PUT                        | `/radius/users/{username}`         | Update user              | `radius.write`  |
| DELETE                     | `/radius/users/{username}`         | Delete user              | `radius.delete` |
| **Check/Reply Attributes** |
| GET                        | `/radius/users/{username}/check`   | Get check attrs          | `radius.read`   |
| PUT                        | `/radius/users/{username}/check`   | Update check             | `radius.write`  |
| GET                        | `/radius/users/{username}/reply`   | Get reply attrs          | `radius.read`   |
| PUT                        | `/radius/users/{username}/reply`   | Update reply             | `radius.write`  |
| **Sessions**               |
| GET                        | `/radius/sessions`                 | List active sessions     | `radius.read`   |
| POST                       | `/radius/sessions/{id}/disconnect` | Disconnect session (CoA) | `radius.manage` |
| **Accounting**             |
| GET                        | `/radius/accounting`               | Query accounting data    | `radius.read`   |

### Request/Response Examples

#### Create NAS

```http
POST /api/v1/radius/nas
Authorization: Bearer {token}
Content-Type: application/json

{
  "nasname": "192.168.1.1",
  "shortname": "AP-LOBBY",
  "type": "mikrotik",
  "secret": "radius_secret_123",
  "description": "Lobby Access Point"
}
```

```json
// Response 201 Created
{
  "id": 1,
  "nasname": "192.168.1.1",
  "shortname": "AP-LOBBY",
  "type": "mikrotik",
  "ports": null,
  "description": "Lobby Access Point",
  "is_active": true,
  "created_at": "2025-12-11T10:00:00Z"
}
```

#### Create RADIUS User

```http
POST /api/v1/radius/users
Authorization: Bearer {token}
Content-Type: application/json

{
  "username": "student001",
  "password": "StudentPass123",
  "groups": ["students"],
  "attributes": {
    "check": [
      {"attribute": "Cleartext-Password", "op": ":=", "value": "StudentPass123"}
    ],
    "reply": [
      {"attribute": "Mikrotik-Rate-Limit", "op": "=", "value": "10M/10M"}
    ]
  }
}
```

#### Query Active Sessions

```http
GET /api/v1/radius/sessions?nas_ip=192.168.1.1&limit=50
Authorization: Bearer {token}
```

```json
// Response 200 OK
{
  "items": [
    {
      "acctsessionid": "abc123",
      "username": "student001",
      "nasipaddress": "192.168.1.1",
      "framedipaddress": "10.0.1.50",
      "acctstarttime": "2025-12-11T08:30:00Z",
      "acctinputoctets": 1024000000,
      "acctoutputoctets": 2048000000,
      "callingstationid": "AA:BB:CC:DD:EE:FF"
    }
  ],
  "total": 1
}
```

---

## 5. Billing Endpoints

### Router: `/api/v1/billing`

| Method                 | Endpoint                           | Description    | Permission         |
| ---------------------- | ---------------------------------- | -------------- | ------------------ |
| **Bandwidth Profiles** |
| GET                    | `/billing/bandwidth-profiles`      | List profiles  | `billing.read`     |
| GET                    | `/billing/bandwidth-profiles/{id}` | Get profile    | `billing.read`     |
| POST                   | `/billing/bandwidth-profiles`      | Create profile | `billing.write`    |
| PATCH                  | `/billing/bandwidth-profiles/{id}` | Update profile | `billing.write`    |
| DELETE                 | `/billing/bandwidth-profiles/{id}` | Delete profile | `billing.write`    |
| **Internet Plans**     |
| GET                    | `/billing/internet-plans`          | List plans     | `billing.read`     |
| GET                    | `/billing/internet-plans/{id}`     | Get plan       | `billing.read`     |
| POST                   | `/billing/internet-plans`          | Create plan    | `billing.write`    |
| PATCH                  | `/billing/internet-plans/{id}`     | Update plan    | `billing.write`    |
| DELETE                 | `/billing/internet-plans/{id}`     | Delete plan    | `billing.write`    |
| **Vouchers**           |
| POST                   | `/billing/vouchers/generate`       | Generate batch | `voucher.generate` |

### Request/Response Examples

#### Generate Voucher Batch

```http
POST /api/v1/billing/vouchers/generate
Authorization: Bearer {token}
Content-Type: application/json

{
  "plan_id": 1,
  "quantity": 100,
  "batch_name": "Event-Dec2025",
  "validity_days": 7
}
```

```json
// Response 201 Created
{
  "batch_id": 5,
  "batch_name": "Event-Dec2025",
  "quantity": 100,
  "plan": "Student Basic",
  "codes": [
    "EVT-A1B2C3",
    "EVT-D4E5F6"
    // ... 98 more
  ],
  "generated_at": "2025-12-11T10:00:00Z"
}
```

---

## 6. Analytics Endpoints

### Router: `/api/v1/analytics`

| Method | Endpoint               | Description         | Permission       |
| ------ | ---------------------- | ------------------- | ---------------- |
| GET    | `/analytics/usage`     | Usage statistics    | `analytics.read` |
| GET    | `/analytics/sessions`  | Session analytics   | `analytics.read` |
| GET    | `/analytics/top-users` | Top bandwidth users | `analytics.read` |
| GET    | `/analytics/top-nas`   | Top NAS by sessions | `analytics.read` |
| GET    | `/analytics/hourly`    | Hourly traffic      | `analytics.read` |
| GET    | `/analytics/daily`     | Daily summary       | `analytics.read` |

### Request/Response Examples

#### Get Usage Statistics

```http
GET /api/v1/analytics/usage?start_date=2025-12-01&end_date=2025-12-11
Authorization: Bearer {token}
```

```json
// Response 200 OK
{
  "period": {
    "start": "2025-12-01T00:00:00Z",
    "end": "2025-12-11T23:59:59Z"
  },
  "total_sessions": 15234,
  "unique_users": 4521,
  "total_input_gb": 1024.5,
  "total_output_gb": 2048.3,
  "avg_session_duration_min": 45.2
}
```

---

## 7. Topology Endpoints

### Router: `/api/v1/topology`

| Method            | Endpoint               | Description        | Permission       |
| ----------------- | ---------------------- | ------------------ | ---------------- |
| **Sites**         |
| GET               | `/topology/sites`      | List sites         | `topology.read`  |
| GET               | `/topology/sites/{id}` | Get site           | `topology.read`  |
| POST              | `/topology/sites`      | Create site        | `topology.write` |
| PATCH             | `/topology/sites/{id}` | Update site        | `topology.write` |
| DELETE            | `/topology/sites/{id}` | Delete site        | `topology.write` |
| **Rooms**         |
| GET               | `/topology/rooms`      | List rooms         | `topology.read`  |
| GET               | `/topology/rooms/{id}` | Get room           | `topology.read`  |
| POST              | `/topology/rooms`      | Create room        | `topology.write` |
| PATCH             | `/topology/rooms/{id}` | Update room        | `topology.write` |
| DELETE            | `/topology/rooms/{id}` | Delete room        | `topology.write` |
| **Racks**         |
| GET               | `/topology/racks`      | List racks         | `topology.read`  |
| GET               | `/topology/racks/{id}` | Get rack           | `topology.read`  |
| POST              | `/topology/racks`      | Create rack        | `topology.write` |
| PATCH             | `/topology/racks/{id}` | Update rack        | `topology.write` |
| DELETE            | `/topology/racks/{id}` | Delete rack        | `topology.write` |
| **Visualization** |
| GET               | `/topology/visual`     | Get topology graph | `topology.read`  |

---

## 8. Policy Endpoints

### Router: `/api/v1/policy`

| Method | Endpoint                  | Description | Permission      |
| ------ | ------------------------- | ----------- | --------------- |
| GET    | `/policy/rules`           | List rules  | `policy.read`   |
| GET    | `/policy/rules/{id}`      | Get rule    | `policy.read`   |
| POST   | `/policy/rules`           | Create rule | `policy.write`  |
| PUT    | `/policy/rules/{id}`      | Update rule | `policy.write`  |
| DELETE | `/policy/rules/{id}`      | Delete rule | `policy.delete` |
| POST   | `/policy/rules/{id}/test` | Test rule   | `policy.read`   |

---

## 9. Automation Endpoints

### Router: `/api/v1/automation`

| Method          | Endpoint                                | Description      | Permission           |
| --------------- | --------------------------------------- | ---------------- | -------------------- |
| **Templates**   |
| GET             | `/automation/templates`                 | List templates   | `automation.read`    |
| POST            | `/automation/templates`                 | Create template  | `automation.write`   |
| PUT             | `/automation/templates/{id}`            | Update template  | `automation.write`   |
| **Deployments** |
| GET             | `/automation/deployments`               | List deployments | `automation.read`    |
| POST            | `/automation/deploy`                    | Deploy config    | `automation.execute` |
| GET             | `/automation/deployments/{id}`          | Get status       | `automation.read`    |
| POST            | `/automation/deployments/{id}/rollback` | Rollback         | `automation.execute` |

---

## 10. Roles Endpoints

### Router: `/api/v1/roles`

| Method | Endpoint             | Description          | Permission     |
| ------ | -------------------- | -------------------- | -------------- |
| GET    | `/roles`             | List roles           | `roles.read`   |
| GET    | `/roles/{id}`        | Get role             | `roles.read`   |
| POST   | `/roles`             | Create role          | `roles.write`  |
| PUT    | `/roles/{id}`        | Update role          | `roles.write`  |
| DELETE | `/roles/{id}`        | Delete role          | `roles.delete` |
| GET    | `/roles/permissions` | List all permissions | `roles.read`   |

---

## 11. System Endpoints

| Method | Endpoint   | Description           | Auth     |
| ------ | ---------- | --------------------- | -------- |
| GET    | `/health`  | Health check          | Public   |
| GET    | `/`        | Welcome message       | Public   |
| GET    | `/metrics` | Prometheus metrics    | Internal |
| GET    | `/docs`    | Swagger UI (dev only) | Public   |

---

## 12. Error Responses

### Standard Error Format

```json
{
  "detail": "Error message here",
  "code": "ERROR_CODE",
  "field": "field_name" // For validation errors
}
```

### HTTP Status Codes

| Code | Meaning                  |
| ---- | ------------------------ |
| 200  | Success                  |
| 201  | Created                  |
| 204  | No Content (deleted)     |
| 400  | Bad Request (validation) |
| 401  | Unauthorized             |
| 403  | Forbidden (permission)   |
| 404  | Not Found                |
| 409  | Conflict (duplicate)     |
| 422  | Unprocessable Entity     |
| 429  | Rate Limited             |
| 500  | Server Error             |

---

_Next: [07-INFRASTRUCTURE.md](./07-INFRASTRUCTURE.md)_
