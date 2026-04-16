# Database Schema (ER Diagram)

## 1. Architecture Decisions

### Why SQLModel?
We chose **SQLModel** because it unifies SQLAlchemy (ORM) and Pydantic (Validation).
- **Benefit**: No need to duplicate `UserDB` and `UserSchema` classes. One class defines both the Table and the API output.

### Index Strategy
Performance is critical for the Accounting table which grows to millions of rows.

| Table | Column | Index Type | Reason |
|-------|--------|------------|--------|
| `accounting_log` | `acctsessionid` | Hash | fast O(1) lookups for Duplicate Checks. |
| `accounting_log` | `acctstarttime` | B-Tree | Range queries ("Usage last month") |
| `users` | `username` | Unique | Login lookups. |

## 2. Core ER Diagram

The CNIAP Enterprise uses PostgreSQL with TimescaleDB extension for handling both relational data (Users, Billing) and time-series data (Traffic Logs).

## Entity Relationship Diagram

```mermaid
erDiagram
    %% Core Users & Auth
    User ||--o{ Role : "assigned"
    User {
        uuid id PK
        string username
        string password_hash
        string full_name
        string email
        string phone_number
        boolean is_active
        datetime created_at
    }
    
    Role {
        uuid id PK
        string name "admin, operator, user"
        json permissions
    }

    %% Network & Topology
    Router ||--o{ NAS : "manages"
    Router {
        uuid id PK
        string hostname
        inet ip_address
        string vendor "Mikrotik, Cisco"
        string location
    }
    
    NAS {
        uuid id PK
        inet ip_address
        string secret
        string nas_identifier
        string shortname
    }

    %% IP Address Management
    Pool ||--o{ PosedIP : "contains"
    Pool {
        uuid id PK
        string name
        cidr network
    }
    
    PosedIP {
        uuid id PK
        inet ip_address
        string status "available, lease, reserved"
        uuid user_id FK
    }

    %% RADIUS / AAA
    User ||--o{ RadiusCheck : "has attributes"
    User ||--o{ RadiusReply : "gets attributes"
    
    RadiusCheck {
        uuid id PK
        uuid user_id FK
        string attribute
        string op
        string value
    }
    
    RadiusReply {
        uuid id PK
        uuid user_id FK
        string attribute
        string op
        string value
    }
    
    NAS ||--o{ RadiusAccounting : "logs usage"
    RadiusAccounting {
        uuid id PK
        uuid user_id FK
        uuid nas_id FK
        datetime acct_start_time
        datetime acct_stop_time
        bigint acct_input_octets
        bigint acct_output_octets
        string acct_terminate_cause
        string framed_ip_address
    }

    %% Billing & Plans
    Plan ||--o{ User : "subscribed to"
    Plan {
        uuid id PK
        string name
        decimal price
        integer speed_limit_up
        integer speed_limit_down
        integer duration_days
    }
    
    Invoice ||--o{ Transaction : "paid by"
    User ||--o{ Invoice : "receives"
    
    Invoice {
        uuid id PK
        uuid user_id FK
        decimal amount
        string status "paid, pending, overdue"
        datetime due_date
    }
```

## Key Tables Explained
- **RadiusAccounting**: High-volume table. Partitioned by time (via TimescaleDB) for efficient querying of historic usage data.
- **RadiusCheck/Reply**: Maps directly to standard FreeRADIUS schemas but linked to our `User` table for referential integrity.
- **PosedIP**: IP Address Management (IPAM) table, tracking individual IP states within a defined CIDR block (Pool).
