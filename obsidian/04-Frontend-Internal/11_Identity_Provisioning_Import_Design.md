# Identity Registry Maintenance: Bulk Import Design (2026-05-18)

## 1. Context & Objective
As part of the CNIAP Enterprise visual parity and operational alignment efforts, the RADIUS Identity Provisioning system has been upgraded. Prior implementations relied on client-side CSV parsing and manual payloads, which bypassed robust backend validation rules, failed to support duplicate integrity checking, and led to severe UX inconsistencies compared to the newly standardized NAS Bulk Asset Ingestion.

This document serves as the authoritative ADR and design reference for the unified bulk provisioning flow.

---

## 2. Architectural Design Parity

```
[CSV Manifest File] 
        │
        ▼ (Multipart Form Data Upload)
[Frontend: UserImportModal] ──(API: importUsersBulk)──► [FastAPI Backend: /users/import]
                                                                  │
                                                                  ├─► [ImportService (Python)]
                                                                  │         │
                                                                  │         ├─► Pydantic validation (RadiusUserCreate)
                                                                  │         ├─► Integrity check (radius_service.user_exists)
                                                                  │         └─► DB transactional create
                                                                  ▼
                                                      [ImportResult JSON Report]
```

### 2.1 API & Payload Integration
- **Import Manifest Endpoint**: `POST /radius/users/import?skip_duplicates=true`
  - Takes `file: UploadFile` via standard `multipart/form-data`. Supports both CSV and XLSX spreadsheet parsing.
  - Enforces server-side Pydantic validation and duplicate protection logic.
- **Template Manifest Endpoint**: `GET /radius/users/import/template?format=csv|xlsx`
  - Retrieves a standard CSV or rich Excel (XLSX) template file with headers: `username, password, full_name, groups, comment, is_active, bandwidth_limit_kbps, upload_limit_kbps, data_quota_mb, time_quota_hours`.
  - Automatically triggers a secure download named `user_import_template.csv` or `user_import_template.xlsx`.

---

## 3. High-Density Visual Parity Specifications

| Component Feature | NAS Bulk Asset Ingestion | Identity Bulk Provisioning |
|---|---|---|
| **Dialog Sizing** | `max-w-2xl` (Centered sm:my-8) | `max-w-2xl` (Centered sm:my-8) |
| **Title Bar Icon** | `BareMetalServer` (Carbon) | `UserAccess` (Carbon) |
| **Tab Layout Style** | Folder-Tab Geometry (`bg-[#131316]`) | Folder-Tab Geometry (`bg-[#131316]`) |
| **Grid Layout** | 2-Column Compact Side-by-Side | 2-Column Compact Side-by-Side |
| **Left Panel** | Drag & Dropzone + skipDuplicates checkbox | Drag & Dropzone + skipDuplicates checkbox |
| **Right Panel** | Template download list + guidance block | Template download list + guidance block |
| **Footer Operations** | WinBox flat industrial buttons | WinBox flat industrial buttons |

---

## 4. Operational Ingestion Report
Upon completion, the server-side JSON response is fed directly into a structured high-fidelity report card:

- **Total Processed**: `result.total_rows`
- **Active Provisioned**: `result.created`
- **Skipped Records**: `result.skipped`
- **Failed Records**: `result.failed`
- **Detail Logs**: Renders exact row numbers, record identifiers, and localized Pydantic validation failures in a table.

---

## 5. Security & Verification Compliance
- **OWASP A01 / Zero Trust**: Bulk imports are fully protected by `Permission.RADIUS_WRITE`.
- **Credential Protection**: Exported registries do not include user passwords.
- **Syntactic & Linting Integrity**: Verified clean with 0 ESLint errors and strict TypeScript typechecking.

---
*Author: engineer@sistem.id*
*Version: v1.0.0-stable*
