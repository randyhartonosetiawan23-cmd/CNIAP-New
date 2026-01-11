# User Interaction Flows

## 1. UML Use Case Diagram
High-level view of what actors can do in the system.

```mermaid
usecaseDiagram
    actor "Network Admin" as Admin
    actor "Student / User" as User
    actor "System / Timer" as System

    package "Campus NMS" {
        usecase "Manage Users & Plans" as UC1
        usecase "Configure NAS Devices" as UC2
        usecase "View Analytics Dashboard" as UC3
        usecase "Generated Voucher" as UC4
        
        usecase "Connect to WiFi" as UC5
        usecase "Buy Internet Package" as UC6
        
        usecase "Check Quota Limits" as UC7
        usecase "Generate Monthly Invoice" as UC8
        usecase "Send Audit Alerts" as UC9
    }

    Admin --> UC1
    Admin --> UC2
    Admin --> UC3
    Admin --> UC4

    User --> UC5
    User --> UC6

    System --> UC7
    System --> UC8
    System --> UC9
```

---

## 2. Activity Diagrams (Critical Flows)

### Flow A: Admin Login (Secure RBAC)
```mermaid
flowchart TD
    Start([Start]) --> Input[Admin enters Creds]
    Input --> Auth{Credentials Valid?}
    
    Auth -- No --> Err[Show Error] --> Input
    Auth -- Yes --> MFA{MFA Enabled?}
    
    MFA -- Yes --> InputMFA[Enter TOTP]
    InputMFA --> VerifyMFA{MFA Valid?}
    VerifyMFA -- No --> Err
    
    MFA -- No --> GenToken[Generate JWT]
    VerifyMFA -- Yes --> GenToken
    
    GenToken --> RBAC[Check Role Permissions]
    RBAC --> Dashboard[Redirect to Dashboard]
    Dashboard --> End([End])
```

### Flow B: Policy Enforcement (Zero Trust)
```mermaid
flowchart TD
    Start([Packet Arrives at NAS]) --> RadiusReq[RADIUS Access-Request]
    RadiusReq --> Rust[Rust Engine Processing]
    
    Rust --> CheckCache{User in Redis?}
    
    CheckCache -- No --> DbLookup[Query DB]
    DbLookup --> UpdateCache[Update Redis]
    
    CheckCache -- Yes --> CheckQuota{Quota > 0?}
    UpdateCache --> CheckQuota
    
    CheckQuota -- No --> Reject[Send Access-Reject]
    Reject --> End
    
    CheckQuota -- Yes --> Policy[Apply QoS Attributes]
    Policy --> Accept[Send Access-Accept]
    Accept --> End
```
