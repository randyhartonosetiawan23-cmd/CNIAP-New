# 1. Metodologi Proyek & Secure SDLC

Dokumentasi kerangka kerja manajemen proyek dan standar keamanan siklus hidup pengembangan sistem CNIAP.

---

## A. Metodologi: "The Modern Agile Stack"

Kami mengadopsi pendekatan **Hybrid Agile** yang disesuaikan untuk kecepatan dan keamanan tinggi.

### 1. Management: Personal Kanban

```mermaid
flowchart LR
    subgraph "Kanban Board"
        A["📋 Backlog"] --> B["📌 To Do"]
        B --> C["🔨 In Progress"]
        D["🔍 Review/Test"] --> E["✅ Done"]
        C --> D
    end
    
    style A fill:#f5f5f5
    style B fill:#fff3cd
    style C fill:#cfe2ff
    style D fill:#d1e7dd
    style E fill:#198754,color:#fff
```

| Kolom | Deskripsi | WIP Limit |
|-------|-----------|-----------|
| **Backlog** | Ide dan fitur masa depan | ∞ |
| **To Do** | Prioritas tinggi, siap dikerjakan | 5 |
| **In Progress** | Sedang dikerjakan | **2** |
| **Review/Test** | Verifikasi dan testing | 3 |
| **Done** | Siap produksi | ∞ |

> **WIP Limit**: Maksimal 2 task per developer di "In Progress" untuk mencegah context switching.

### 2. Git Workflow: Trunk-Based Development

```mermaid
gitGraph
    commit id: "main (stable)"
    branch feature/login
    commit id: "feat: implement"
    commit id: "fix: edge case"
    checkout main
    merge feature/login id: "PR #42 merged"
    commit id: "main (updated)"
    branch feature/billing
    commit id: "feat: vouchers"
    checkout main
    merge feature/billing id: "PR #43 merged"
```

| Aspek | Trunk-Based | GitFlow |
|-------|-------------|---------|
| Branch Utama | `main` selalu deployable | `develop` sebagai staging |
| Feature Branch | < 48 jam | Bisa berminggu-minggu |
| Release Branch | ❌ Tidak ada | ✅ Ada |
| Kompleksitas | 🟢 Rendah | 🔴 Tinggi |

**Alur (Flow):**
1. `git checkout -b feature/login-page`
2. Coding & Commit (atomic commits)
3. Push & Open Pull Request ke `production`
4. CI/CD Checks **MUST PASS** ✅
5. Squash & Merge

---

## B. Siklus Hidup Pengembangan Perangkat Lunak Aman (Secure SDLC)

Keamanan bukan fitur tambahan, melainkan pondasi di **setiap fase**. 

### Pemetaan Standar: OWASP SAMM v2 & NIST 800-218 (SSDF)

Kami menyelaraskan proses pengembangan dengan **OWASP Software Assurance Maturity Model (SAMM)** dan **NIST Secure Software Development Framework (SSDF)**.

| Fase SDLC | Fungsi Bisnis SAMM | Kontrol SSDF | Aktivitas Kunci |
| :--- | :--- | :--- | :--- |
| **1. Perencanaan** | *Governance*, *Threat Assessment* | PO.1 (Define Policies) | Threat Modeling (STRIDE), Analisis Risiko |
| **2. Desain** | *Secure Architecture* | PS.1 (Protect Software) | Zero Trust Architecture, Review Desain Keamanan |
| **3. Implementasi** | *Secure Build* | PW.1-6 (Produce Secure) | Secure Coding (Clean Code), Dependency Management |
| **4. Verifikasi** | *Security Testing* | RV.1 (Identify Vulns) | SAST, DAST, IAST, Code Review Otomatis |
| **5. Operasi** | *Operational Management* | RV.3 (Analyze Vulns) | Incident Response, Log Monitoring, Patching |

---

### Phase 1: Planning (Threat Modeling)

**Tujuan**: Identifikasi risiko **sebelum** menulis kode.

| Aset | Ancaman | Dampak | Mitigasi |
|-------|--------|--------|------------|
| Kredensial Pengguna | Pencurian kredensial | Pengambilalihan akun | Hashing Argon2id, MFA |
| Perangkat Jaringan | Akses tidak sah | Kompromi jaringan | SSH keys, Whitelist IP |
| Database | SQL Injection | Pelanggaran data | ORM, parameterized queries |
| API | DDoS | Layanan tidak tersedia | Rate limiting, **eBPF/XDP Shield** |
| Traffic | Volume Spike/Dip | Bottleneck Jaringan | **AI-Driven Forecasting** |

**Alat**: OWASP Threat Dragon, Analisis STRIDE

---

### Phase 2: Design (Arsitektur Zero Trust)

**Prinsip**: "Never Trust, Always Verify"

```mermaid
graph TB
    subgraph "Zero Trust Layers"
        L0["🛡️ Kernel Layer<br>eBPF/XDP Firewall"]
        L1["🌐 Network Layer<br>Micro-segmentation"]
        L2["🔐 Identity Layer<br>JWT + RBAC"]
        L3["📦 Workload Layer<br>Container isolation"]
        L4["💾 Data Layer<br>Encryption at rest"]
    end
    
    L0 --> L1 --> L2 --> L3 --> L4
```

| Prinsip | Implementasi |
|---------|-------------|
| Micro-Segmentation | Docker networks: `frontend`, `backend`, `data` |
| Least Privilege | Service accounts dengan permission minimal |
| Secure Defaults | App gagal start jika env vars tidak lengkap |
| Defense in Depth | Multiple security layers (Lapisan keamanan ganda) |

---

### Phase 3: Development (Secure Coding)

**Standar yang Diterapkan**:
- OWASP Secure Coding Practices
- OWASP Cheat Sheet Series

| Praktik | Alat/Metode | Contoh |
|----------|-------------|---------|
| Type Safety | Python Type Hints | `user_id: UUID` |
| Validasi Input | Pydantic v2 | Validasi skema pada semua request |
| Parameterized Queries | SQLAlchemy ORM | Tidak ada raw SQL strings |
| Manajemen Rahasia | Environment Variables | File `.env`, tidak ada hardcoded secrets |
| Dependency Pinning | `uv.lock`, `pnpm-lock.yaml` | Reproducible builds |
| Polyglot Standard | Python / Rust / Go / C | Unified build via Docker multi-stage |

---

### Phase 4: Verification (Automated Security Testing)

```mermaid
flowchart LR
    subgraph "CI/CD Security Gates"
        A["📝 Code Push"] --> B["🔍 SAST<br>Ruff, Mypy, Bandit"]
        B --> C["📦 SCA<br>pip-audit, cargo-audit"]
        C --> D["🐷 Secrets<br>TruffleHog"]
        D --> E["🏗️ IaC<br>Trivy"]
        E --> F["⚡ DAST<br>OWASP ZAP"]
        F --> G["✅ Deploy"]
    end
```

| Tipe Tes | Alat | Apa yang Dideteksi |
|-----------|------|-----------------|
| **SAST** | Bandit | Hardcoded secrets, fungsi tidak aman |
| **SCA** | pip-audit | Dependensi rentan (CVEs) |
| **Secret Scan** | TruffleHog | API keys di git history |
| **IaC Scan** | Trivy | Miskonfigurasi Dockerfile |
| **DAST** | OWASP ZAP | Kerentanan Runtime (injection, XSS) |
| **Unit Tests** | pytest | Verifikasi logika bisnis |

---

### Phase 5: Operations (Continuous Monitoring)

| Aktivitas | Frekuensi | Alat |
|----------|-----------|------|
| **Review Audit Log** | Harian | PostgreSQL audit_logs |
| **Pembaruan Dependensi** | Mingguan | Alert Dependabot |
| **Security Patching** | Saat rilis CVE | Rebuild image Docker |
| **Monitoring Performa** | Real-time | Prometheus/Grafana (direncanakan) |

**Tingkat Respons Insiden**:

| Keparahan | Waktu Respons | Tindakan |
|----------|---------------|--------|
| 🔴 Critical | < 1 jam | Isolasi, notifikasi, patch |
| 🟠 High | < 24 jam | Investigasi, patch |
| 🟡 Medium | < 72 jam | Monitor, jadwalkan perbaikan |
| 🟢 Low | Sprint berikutnya | Tambahkan ke backlog |

---

## C. Metrik Kualitas (Quality Metrics)

| Metrik | Target | Saat Ini |
|--------|--------|---------|
| Code Coverage | > 80% | 75% |
| Isu SAST (High) | 0 | 0 ✅ |
| CVE Kritis SCA | 0 | 0 ✅ |
| Mean Time to Merge | < 24 jam | ~12 jam ✅ |
| Frekuensi Deployment | Harian | Harian ✅ |

---

> *"Security is everyone's job, not just the security team."* — DevSecOps Manifesto
