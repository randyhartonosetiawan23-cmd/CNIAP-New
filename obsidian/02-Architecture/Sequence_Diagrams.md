# System Sequence Diagrams

These diagrams detail the step-by-step message exchange between system components.

## 1. 802.1X / Hotspot Authentication Flow
**Scenario**: User connects to WiFi and authenticates successfully.

```mermaid
sequenceDiagram
    participant Client
    participant AP as Access Point (NAS)
    participant Radius as FreeRADIUS
    participant Rust as Rust Engine
    participant Redis
    participant DB as PostgreSQL

    Client->>AP: Connect & Send Credentials
    AP->>Radius: RADIUS Access-Request (User, Pass)
    Radius->>Rust: FFI Call / HTTP Webhook
    
    Rust->>Redis: Check Cached Session
    alt Cache Miss
        Rust->>DB: Query User & Plan
        DB-->>Rust: User Record
        Rust->>Redis: Set Cache (TTL 5m)
    end

    Rust->>Rust: Validate Password (Argon2) & Plan Status
    
    alt Valid
        Rust-->>Radius: OK (Attributes: Rate-Limit, VLAN)
        Radius-->>AP: Access-Accept
        AP-->>Client: Connection Established
    else Invalid
        Rust-->>Radius: Reject
        Radius-->>AP: Access-Reject
        AP-->>Client: Connection Failed
    end
```

## 2. Change of Authorization (CoA) Flow
**Scenario**: Admin manually kicks a user from the Dashboard.

```mermaid
sequenceDiagram
    participant Admin as Dashboard
    participant API as Backend API
    participant Engine as Rust Engine
    participant AP as Mikrotik (NAS)

    Admin->>API: POST /api/v1/sessions/{id}/disconnect
    API->>Engine: Kick User Command (GRPC/Queue)
    Engine->>AP: RADIUS CoA-Request (Disconnect)
    AP-->>Engine: CoA-ACK (Success)
    Engine->>API: Result: Disconnected
    API-->>Admin: 200 OK (User Kicked)
```

## 3. Billing Payment Processing
**Scenario**: Student pays for a plan via Payment Gateway.

```mermaid
sequenceDiagram
    participant Student
    participant PG as Payment Gateway
    participant API as Backend
    participant Worker as TaskIQ Worker
    participant DB as Database

    Student->>PG: Complete Payment
    PG->>API: Webhook (Payment Success)
    API->>Worker: Enqueue "Process Payment" Task
    API-->>PG: 200 OK
    
    Worker->>DB: Get Invoice
    Worker->>DB: Update Invoice Status = PAID
    Worker->>DB: Create Subscription Plan
    Worker->>Student: Send Receipt Email
```
