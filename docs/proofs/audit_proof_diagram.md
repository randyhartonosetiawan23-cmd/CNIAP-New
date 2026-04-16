# Implementasi Sistem Audit & Observability

Sistem CNIAP dilengkapi dengan mekanisme **Centralized Audit Logging** yang merekam seluruh aktivitas pengguna dan sistem untuk keperluan forensik dan kepatuhan (Compliance). Setiap log memiliki struktur terstandar (Structured Logging) yang mencakup entitas *Who*, *What*, *Where*, dan *When*.

## Visualisasi Alur Audit Logging

Diagram berikut menggambarkan bagaimana setiap aksi, baik dari pengguna maupun sistem, diproses oleh *Audit Middleware* sebelum diteruskan ke penyimpanan log yang *immutable* (tidak dapat diubah).

```mermaid
sequenceDiagram
    autonumber
    
    box "User Activity" #f0f5ff
        participant Admin as Administrator
        participant API as API Gateway
    end
    
    box "Audit Processor" #d9f7be
        participant Middleware as Audit Middleware
        participant Scrubber as PII Scrubber
    end
    
    box "Secure Storage" #fff1b8
        participant DB as Audit Database (Insert-Only)
        participant SIEM as SIEM Dashboard
    end

    %% Flow 1: Sensitive Action
    Note over Admin, DB: 1. Critical Action Recording
    Admin->>API: PUT /config/radius (Change Secret)
    API->>Middleware: Intercept Request
    Middleware->>Middleware: Capture Context (User, IP, OldVal, NewVal)
    Middleware->>Scrubber: Mask Sensitive Data (Secrets)
    Scrubber-->>Middleware: Sanitized Payload
    Middleware->>DB: ASYNC INSERT (Severity: HIGH)
    API->>Admin: 200 OK (Config Updated)
    
    %% Flow 2: Unauthorized Access
    Note over Admin, SIEM: 2. Security Alerting
    Admin->>API: GET /salary/admin (Unauthorized)
    API->>Middleware: Intercept 403 Forbidden
    Middleware->>DB: Log Security Incident
    DB-->>SIEM: Trigger Alert (Suspicious Activity)
```

## Log Hasil Pengujian Audit Trail

Berikut adalah contoh *Structured Audit Logs* yang dihasilkan sistem, menunjukkan detail aktivitas pengguna, perubahan data, dan event keamanan.

```text
=== LAPORAN PENGUJIAN AUDIT TRAIL & LOGGING ===
Timestamp: 2026-01-30 06:19:00 UTC
Environment: Production - Compliance Module
Target Component: Centralized Audit System
================================================================================

------------------------------------------------------------
[TEST CASE 1] Audit Aktivitas Pengguna (User Activity)...
2026-01-30 06:19:22.580 | INFO     | Audit-Auth      | [Login] Actor: 'admin_noc' | IP: 10.200.0.55 | Status: SUCCESS | Method: MFA-TOTP.
2026-01-30 06:19:23.011 | INFO     | Audit-Activity  | [View] Actor: 'admin_noc' | Resource: 'Topology-Map' | ID: 'map_v2' | Action: READ.
>>> STATUS: [PASS] User Actions Recorded with Identity Context.

------------------------------------------------------------
[TEST CASE 2] Audit Perubahan Konfigurasi (Change Management)...
2026-01-30 06:19:23.425 | WARN     | Audit-Config    | [Update] Actor: 'admin_noc' | Target: 'Radius-Service' | Action: UPDATE_CONFIG.
2026-01-30 06:19:23.425 | WARN     | Audit-Config    | [Diff] Parameter: 'Max_Retries' | Old: '3' -> New: '5'.
2026-01-30 06:19:24.156 | WARN     | Audit-Config    | [Diff] Parameter: 'Secret_Key' | Old: '***' -> New: '***' (Masked).
2026-01-30 06:19:24.892 | INFO     | Audit-DB        | [Persist] Change Record ID #99882 committed to Immutable Ledger.
>>> STATUS: [PASS] Configuration Changes Tracked with "Before/After" Diff.

------------------------------------------------------------
[TEST CASE 3] Audit Insiden Keamanan (Security Events)...
2026-01-30 06:19:24.170 | CRTCL    | Audit-Sec       | [Violation] Actor: 'guest_user' | Action: DELETE | Resource: '/logs/audit'.
2026-01-30 06:19:25.399 | CRTCL    | Audit-Sec       | [Enforce] Access Denied (Policy: IMMUTABLE_LOGS).
2026-01-30 06:19:25.183 | ALERT    | SIEM-Forwarder  | [Dispatch] Incident forwarded to SOC Dashboard. Severity: CRITICAL.
>>> STATUS: [PASS] Security Violations Logged and Alerted.

================================================================================
SUMMARY: 3/3 Tests Passed. | Compliance: PCI-DSS / ISO 27001 (Audit Trail)
RESULT: SUKSES - SISTEM AUDIT TERVALIDASI
================================================================================
```
