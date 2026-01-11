# Konfigurasi Pipeline CI/CD (CI/CD Pipeline Configuration)

> **Terakhir Diperbarui**: 26 Desember 2025
> **Status**: ✅ Production Ready

## Ikhtisar (Overview)

Campus NMS menggunakan pipeline GitHub Actions CI/CD yang komprehensif yang menegakkan gerbang kualitas (quality gates) di seluruh komponen monorepo polyglot.

## Tahapan Pipeline (Pipeline Stages)

```mermaid
flowchart LR
    A[Push] --> B[Backend Quality]
    A --> C[Frontend Build]
    A --> D[Go Engine]
    A --> E[Rust Engine]
    B --> F[SAST]
    B --> G[DAST]
    F --> H[Deploy]
    G --> H
```

### 1. Kualitas Backend (Backend Quality)

| Langkah | Alat | Deskripsi |
|------|------|-------------|
| Lint | Ruff | Python linting dan formatting |
| Type Check | Mypy | Static type analysis |
| Unit Tests | Pytest | 139+ test cases |
| Integration Tests | Pytest + AsyncClient | Pengujian jalur kritis |

### 2. Pengujian Keamanan (SAST) - Static

**Alat**: Semgrep

**File Konfigurasi**: `.semgrepignore`

| Rule Pack | Tujuan |
|-----------|---------|
| p/owasp-top-ten | Kerentanan OWASP Top 10 |
| p/python | Pola keamanan Python |
| p/security-audit | Audit keamanan umum |
| p/sql-injection | Deteksi SQL injection |
| p/xss | Cross-site scripting |
| p/jwt | Keamanan JWT |

**Pemblokiran Berbasis Keparahan (Severity-Based Blocking)**:
- `ERROR` severity → **Blokir pipeline**
- `WARNING` severity → Log tapi lolos
- `INFO` severity → Log tapi lolos

**Pengecualian** (`.semgrepignore`):
- `**/tests/**` - File test
- `**/migrations/**` - Migrasi database
- `**/node_modules/**` - Dependensi
- `**/infrastructure/**` - IaC (dipindai oleh Trivy)

### 3. Pengujian Keamanan (DAST) - Dynamic

**Alat**: OWASP ZAP

**Alur Scan**:
1. Mulai server backend
2. Verifikasi health check
3. Mulai daemon ZAP
4. Import definisi OpenAPI
5. Jalankan Spider untuk penemuan URL (~323 URLs)
6. Jalankan Active Scan
7. Generate laporan SARIF

**Timeout**: 120 menit

### 4. Komponen Lainnya

| Komponen | Alat Build | Tes |
|-----------|------------|-------|
| Frontend | pnpm + Next.js | Vitest + Playwright |
| Go Engine | go build | go test |
| Rust Engine | cargo build | cargo test |

## File Kunci (Key Files)

| File | Tujuan |
|------|---------|
| `.github/workflows/ci-cd.yml` | Definisi pipeline utama |
| `.semgrepignore` | Pola pengecualian SAST |
| `backend/pyproject.toml` | Dependensi dan konfigurasi Python |

## Pembaruan Terkini

### 26 Desember 2025

- Memperbaiki hubungan entitas tes integrasi (BandwidthProfile → InternetPlan → Voucher)
- Menambahkan `.semgrepignore` dengan pemblokiran berbasis keparahan
- Meningkatkan scan ZAP DAST dengan pendekatan spider-first
- Memperbaiki kerentanan CWE-598: Password di URL
- Menambahkan metode `ZabbixIntegrationService.delete_host_if_exists()`

## Pemantauan (Monitoring)

Status pipeline terlihat di:
- Tab GitHub Actions
- Laporan ZAP diunggah sebagai artifacts
- Laporan SARIF untuk peringatan code scanning
