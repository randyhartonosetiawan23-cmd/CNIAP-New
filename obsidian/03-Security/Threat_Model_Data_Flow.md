# Threat Model & Data Flow Diagram

## Data Flow Diagram (DFD) with Trust Boundaries
We use the **STRIDE** model to identify threats at each boundary.

```mermaid
flowchart TD
    %% Entities
    UserExt[External User]
    AdminInt[Internal Admin]

    %% Processes
    WAF[WAF / Reverse Proxy]
    API[Backend API]
    Auth[Auth Service]
    Radius[RADIUS Server]

    %% Data Stores
    DB[(Database)]
    Logs[(Audit Logs)]

    %% Boundaries
    subgraph Internet [Untrusted Zone]
        UserExt
    end

    subgraph DMZ [DMZ - Public Facing]
        WAF
        Radius
    end

    subgraph Internal [Trusted Zone]
        API
        Auth
        AdminInt
        DB
        Logs
    end

    %% Flows
    UserExt -->|HTTP (Spoofing?)| WAF
    WAF -->|Sanitized Req| API
    
    API -->|Read/Write (Injection?)| DB
    API -->|Log (Tampering?)| Logs
    
    AdminInt -->|HTTPS (Priv Elevation?)| API
    
    Radius -->|Auth Req| Auth
    Auth -->|Credentials| DB

    %% Threats (STRIDE)
    style Internet fill:#ffcccc,stroke:#ff0000
    style DMZ fill:#ffffcc,stroke:#aaaa00
    style Internal fill:#ccffcc,stroke:#00aa00
```

## Threat Analysis (STRIDE)
1.  **Spoofing**: Attackers pretending to be Admin.
    *   *Mitigation*: MFA, Strong JWT signatures, IP Whitelisting for Admin routes.
2.  **Tampering**: Modifying Audit Logs to hide tracks.
    *   *Mitigation*: Audit logs are Write-Only (WORM) or shipped to external rigid storage.
3.  **Repudiation**: Denial of performing an action.
    *   *Mitigation*: Comprehensive logging of every atomic action (Who, What, When).
4.  **Information Disclosure**: Leaking User PII.
    *   *Mitigation*: Data Encryption at Rest, TLS 1.3 in Transit.
5.  **Denial of Service**: Overloading RADIUS/API.
    *   *Mitigation*: Rate Limiting (Redis), Fail2Ban on WAF.
6.  **Elevation of Privilege**: User accessing Admin API.
    *   *Mitigation*: Strict RBAC checks on every endpoint.
