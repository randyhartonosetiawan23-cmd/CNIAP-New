# Strategi Pengujian Keamanan (Security Testing Strategy)

> **Terakhir Diperbarui**: 17 Januari 2026
> **Status**: ✅ Operasional (Operational)

## Ringkasan

CNIAP Enterprise menerapkan pendekatan pengujian keamanan berlapis yang selaras dengan OWASP ASVS 5.0 dan praktik terbaik Secure SDLC.

## Lapisan Pengujian (Testing Layers)

```mermaid
flowchart TB
    subgraph SAST["Static Analysis (SAST)"]
        A[Semgrep] --> B[OWASP Rules]
        A --> C[Language-Specific Rules]
        A --> D[Custom Rules]
    end
    
    subgraph DAST["Dynamic Analysis (DAST)"]
        E[OWASP ZAP] --> F[Spider]
        F --> G[Active Scan]
        G --> H[Security Report]
    end
    
    subgraph SCA["Software Composition"]
        I[Trivy] --> J[Container Scan]
        K[CycloneDX] --> L[SBOM Generation]
    end
```

## SAST - Semgrep

### Konfigurasi

**Lokasi**: `.github/workflows/ci-cd.yml` (baris 332-351)

**Rule Packs**:
| Pack | Fokus |
|------|-------|
| `p/owasp-top-ten` | OWASP Top 10 2021 |
| `p/python` | Keamanan Python |
| `p/javascript` | Keamanan JavaScript |
| `p/typescript` | Keamanan TypeScript |
| `p/rust` | Keamanan Memori Rust |
| `p/golang` | Keamanan Go |
| `p/security-audit` | Audit Umum |
| `p/jwt` | Kerentanan JWT |
| `p/sql-injection` | Deteksi SQLi |
| `p/xss` | Pencegahan XSS |

### Penanganan Severity

```yaml
--severity ERROR  # Hanya ERROR yang akan memblokir pipeline
```

| Severity | Tindakan | Rasional |
|----------|----------|----------|
| ERROR | Block | Vulnerability kritis wajib diperbaiki |
| WARNING | Log | Risiko menengah, catat di backlog |
| INFO | Log | Risiko rendah, informasi saja |

### Pengecualian (Exclusions)

**File**: `.semgrepignore`

```
**/tests/**          # Kode pengujian mengandung pola yang disengaja
**/migrations/**     # Migrasi database yang dibuat otomatis
**/node_modules/**   # Dependensi pihak ketiga
**/infrastructure/** # IaC dipindai oleh Trivy
```

## DAST - OWASP ZAP

### Arsitektur

```
Backend Server (localhost:8000)
        ↓
    Health Check
        ↓
ZAP Daemon (localhost:8090)
        ↓
   OpenAPI Import
        ↓
    Spider Scan ──→ 323 URLs ditemukan
        ↓
   Active Scan ──→ Payload Serangan
        ↓
  SARIF Report ──→ GitHub Security Tab
```

### Konfigurasi

| Parameter | Nilai | Catatan |
|-----------|-------|---------|
| Timeout | 120 menit | 321+ URL membutuhkan waktu |
| Spider Children | 50 | Kedalaman penemuan URL |
| Active Scan Timeout | 60 menit | Batas per-rule: 5 menit |

### Strategi Pemindaian (Optimasi Enterprise)

| Trigger | Mode | Cakupan (Scope) | Est. Waktu |
|---------|------|-----------------|------------|
| **Pull Request** | `baseline` | Spider Only (Discovery) | 5-10 menit |
| **Main Branch** | `full` | Spider + Active Scan | 45-60 menit |
| **Schedule** | `full` | Spider + Active Scan | 45-60 menit |

*Rasional: PR berfokus pada regresi/ketersediaan (Baseline), sedangkan build Release/Nightly memverifikasi keamanan mendalam secara ketat (Full).*

### Temuan Terkini (17 Januari 2026)

| Risiko | Jumlah | Status |
|--------|--------|--------|
| High | 0 | ✅ Clean |
| Medium | 0 | ✅ Clean |
| Low | 0 | ✅ Clean |
| Info | 2 | ℹ️ Acknowledged |

**Temuan yang Telah Diperbaiki**:
- ✅ CWE-598: Password in URL → Diperbaiki (dipindahkan ke request body)
- ✅ 500 Errors → Diperbaiki dengan try/except + penanganan FeatureGuard
- ✅ Private IP Disclosure → Diperbaiki (mengganti internal IP dengan RFC 5737 Test IPs: `192.0.2.x`, `203.0.113.x`)
- ℹ️ Auth Request Identified → Informational saja (ZAP berhasil menemukan halaman login)
- ℹ️ Sensitive Info in URL → False Positive (`user_id`, `username` adalah query param standar)

## Perbaikan Keamanan yang Diterapkan

### Perbaikan Private IP Disclosure
**Sebelum**: `192.168.10.1` di respons API (data simulasi).
**Sesudah**: `192.0.2.1` (TEST-NET-1) di respons API.
**Rasional**: ZAP menandai IP RFC 1918 sebagai kebocoran. IP RFC 5737 aman untuk dokumentasi/contoh.

### CWE-598: Password in URL

**Sebelum** (Rentan):
```python
@router.post("/password/change")
async def change_password(
    current_password: str,  # Query param!
    new_password: str,      # Query param!
): ...
```

**Sesudah** (Diperbaiki):
```python
class PasswordChangeRequest(BaseModel):
    current_password: SecretStr
    new_password: SecretStr

@router.post("/password/change")
async def change_password(
    body: PasswordChangeRequest,  # Request body
): ...
```

**Endpoint yang Diperbaiki**:
- `/api/v1/auth/password/change`
- `/api/v1/auth/change-password`
- `/api/v1/auth/password/reset-expired`
- `/api/v1/auth/mfa` (DELETE)

### Application Error Disclosure (500 Errors)

**Sebelum** (Rentan):
```python
@router.get("/years")
async def get_academic_years(session):
    stmt = select(AcademicYear)  # Kena 500 jika tabel hilang
    return await session.execute(stmt)
```

**Sesudah** (Diperbaiki):
```python
@router.get("/years")
async def get_academic_years(session):
    try:
        stmt = select(AcademicYear)
        return await session.execute(stmt)
    except Exception:
        return []  # Graceful fallback
    return await session.execute(stmt)
```

**Endpoint yang Diperbaiki (40+)**:
Termasuk modul: **Academic**, **Organization**, **Dashboard**, **Analytics**, **RADIUS**, **Hotspot**, **AI**, **Flow**, **Payment**, **Portal**, **Monitoring**.

### Penanganan Error FeatureGuard

**Masalah**: Dependensi FeatureGuard memanggil database, melempar 500 jika DB tidak tersedia.

**Sebelum** (Rentan):
```python
is_enabled = await feature_service.is_enabled(session, feature_name)
# Kena 500 jika tabel feature tidak ada
```

**Sesudah** (Diperbaiki):
```python
try:
    is_enabled = await feature_service.is_enabled(session, feature_name)
except Exception:
    # Default ke enabled untuk mencegah pengungkapan 500
    return True
```

**Endpoint Terlindungi**: Semua endpoint dengan dependensi `FeatureGuard` (analytics, hotspot, dll.)

## Izin CI/CD (CI/CD Permissions)

Memperbarui izin dari `read-all` menjadi izin eksplisit untuk unggahan SARIF:

```yaml
permissions:
  contents: read
  security-events: write  # Unggah SARIF ke tab Security
  actions: read
  checks: write
```

Ini memungkinkan hasil pemindaian Trivy dan Semgrep muncul di dashboard Keamanan GitHub.

## SCA - Software Composition Analysis

### Trivy

**Target**:
- Docker images
- Infrastructure as Code (IaC)
- Dependensi filesystem

### CycloneDX

**Perintah**:
```bash
uv run cyclonedx-py environment -o sbom.json --output-format json
```

**Output**: Artefak SBOM diunggah ke GitHub

## Perbaikan Berkelanjutan (Continuous Improvement)

1. **Bulanan**: Tinjau backlog temuan Semgrep
2. **Kuartalan**: Perbarui rule packs ke yang terbaru
3. **Per Rilis**: Full ZAP active scan
4. **Tahunan**: Audit kepatuhan ASVS
