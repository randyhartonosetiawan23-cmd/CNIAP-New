# Pipa Integrasi & Deployment Berkelanjutan (CI/CD Pipeline) Detail

> **Platform**: GitHub Actions / GitLab CI (Agnostik)
> **Model**: Trunk-Based Development
> **Filosofi**: "Fail Fast, Feedback Loops, Secure Supply Chain"

Dokumen ini menjelaskan mekanisme otomatisasi DevOps CNIAP secara rinci, termasuk spesifikasi *Quality Gates*, alat pemindaian keamanan, dan strategi deployment tanpa downtime.

---

## 1. Topologi Pipeline

Pipeline dibagi menjadi 3 Tahapan Utama (*Stage*) yang berjalan sekuensial, dengan pekerjaan (*Jobs*) yang berjalan paralel di dalamnya.

```mermaid
graph LR
    Start((Commit)) --> CI[STAGE 1: CI & Quality]
    CI --> Security[STAGE 2: Security Audit]
    Security --> CD[STAGE 3: Delivery & Deploy]
    
    subgraph "Stage 1: CI (Fail Fast)"
        Lint[Linting & Format]
        Unit[Unit Tests]
        Type[Type Check (Mypy)]
    end
    
    subgraph "Stage 2: Security (Deep Scan)"
        SAST[SAST Code Scan]
        SCA[Dependency Check]
        Secret[Secret Detection]
        Container[Container Scan]
    end
    
    subgraph "Stage 3: CD (Production)"
        Build[Build Optimized Image]
        Push[Push to Registry]
        Migrate[DB Migration]
        Swap[Rolling Update]
    end
```

---

## 2. Detail Pekerjaan (Job Specifications)

### Stage 1: Continuous Integration (CI)
*Tujuan: Memastikan kode bersih, terformat, dan berfungsi secara logika.*

1.  **Job: Linting & Formatting**
    *   **Tools**: `Ruff` (Python), `Prettier` (JS/TS/MD), `shfmt` (Shell).
    *   **Peraturan**: Wajib lolos tanpa warning. Kode yang tidak rapi otomatis ditolak.
2.  **Job: Type Checking (Strict)**
    *   **Tools**: `Mypy` (Python), `tsc` (TypeScript).
    *   **Config**: `disallow_untyped_defs = True`. Tidak boleh ada fungsi tanpa definisi tipe.
3.  **Job: Unit Testing**
    *   **Tools**: `pytest` (Backend), `vitest` (Frontend).
    *   **Threshold**: Minimal 80% Code Coverage.
    *   **Artifact**: Laporan cakupan XML (untuk badge coverage).

### Stage 2: Security & Audit
*Tujuan: Menemukan kerentanan sebelum kode dijadikan binary/image.*

1.  **Job: SCA (Software Composition Analysis)**
    *   **Tools**: `pip-audit`, `npm audit`, `cargo audit`.
    *   **Fungsi**: Mencocokkan file lock/dependensi dengan database CVE global.
    *   **Tindakan**: Gagal jika ada *High/Critical Severity Vulnerability*.
2.  **Job: SAST (Static Application Security Testing)**
    *   **Tools**: `Bandit` (Python), `SonarQube` (Opsional).
    *   **Fungsi**: Mencari pola kode tidak aman (SQL injection string, hardcoded password, penggunaan `eval()`).
3.  **Job: Secret Detection**
    *   **Tools**: `TruffleHog` / `GitGuardian`.
    *   **Fungsi**: Memindai seluruh history git commit untuk mencari kunci API, Private Key, atau Password yang tidak sengaja tertulis.

### Stage 3: Continuous Deployment (CD)
*Tujuan: Mengirim kode aman ke lingkungan produksi dengan aman.*

1.  **Job: Container Build (Hybrid Multi-Stage)**
    *   **Strategi**: Multi-stage build (Compiling & Embedding).
    *   **Automated Step**: `RUN go generate ./...` memicu kompilasi Program C Kernel (eBPF/XDP) menggunakan `clang/llvm`.
    *   **Safety**: Image akhir ("Runner") tidak berisi compiler (`gcc/clang`), source code mentah, atau file development. Hanya binary statis yang telah berisi bytecode eBPF (via `go:embed`).
    *   **Base Image**: `alpine:3.21` atau `gcr.io/distroless/cc-debian12` (Minimalis & Aman).
2.  **Job: Push Registry**
    *   Image diberi tag ganda: `latest` dan `sha-<git_commit_hash>` (immutable tag) untuk kemudahan rollback.
3.  **Job: Deployment (Rolling Update)**
    *   Menggunakan `docker stack deploy` atau `helm upgrade`.
    *   **Healthcheck**: Container baru hanya menerima trafik setelah endpoint `/health` merespon 200 OK.
    *   **Zero Downtime**: Container lama dimatikan *setelah* container baru siap.

---

## 3. Strategi Penanganan Kegagalan (Failure & Rollback)

### Skenario 1: Pipeline Gagal di CI/Security
*   **Dampak**: Build berhenti. Tidak ada image yang dibuat. PR diblokir.
*   **Tindakan**: Developer mendapat notifikasi via Email/Slack. Wajib memperbaiki kode dan push ulang.

### Skenario 2: Gagal Deploy (Container Baru Crash/Loop)
*   **Mekanisme**: Platform orkestrasi (Docker Swarm/K8s) mendeteksi container gagal start/healthcheck fail.
*   **Tindakan Otomatis**: Rollback otomatis ke revisi deployment sebelumnya yang stabil.
*   **Notifikasi**: Alert Kritis ke Tim Ops ("Deployment Failed - Rolled Back").

### Skenario 3: Bug Lolos ke Produksi (Logic Error)
*   **Tindakan Manual**: Admin memicu pipeline "Rollback" khusus yang men-deploy image dengan tag versi sebelumnya (misal: `v1.2.4` menggantikan `v1.2.5`).

---

## 4. Konfigurasi Lingkungan (Environment Management)

Pipeline membedakan target deployment berdasarkan branch Git:

| Branch Git | Lingkungan Target | Trigger | Perilaku |
| :--- | :--- | :--- | :--- |
| `feature/*` | **Ephemeral** | Push | Hanya menjalankan CI & Security Test. Tidak deploy. |
| `develop` | **Staging/Dev** | Merge | Deploy ke server staging. Reset clean DB (opsional). |
| `main` | **Production** | Tag/Release | Deploy ke Production. Membutuhkan *Manual Approval* (opsional). |

---

> *"Automation is the ultimate form of documentation. If it's in the pipeline, it's real."*
