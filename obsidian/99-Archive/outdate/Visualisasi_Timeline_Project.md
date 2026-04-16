# Visualisasi Timeline Lengkap CNIAP v2.0

Berikut adalah **Gantt Chart Detail** yang mencakup seluruh aktivitas teknis per fase. Anda dapat menggunakan kode Mermaid ini untuk dirender di Obsidian atau tool diagram lainnya.

```mermaid
gantt
    title Jadwal Pelaksanaan Pengembangan Sistem CNIAP v2.0
    dateFormat  YYYY-MM-DD
    axisFormat  %d-%b
    tickInterval 1week
    todayMarker off

    section 1. Planning Design
    Analisis Kebutuhan & Threat Modeling (STRIDE) :done, a1, 2025-10-07, 2d
    Desain Arsitektur & ERD Database              :done, a2, after a1, 3d
    Setup Git Repo & Tech Stack Decision          :done, a3, after a2, 2d

    section 2. Proof of Concept
    Setup Backend FastAPI & UV                    :done, b1, 2025-10-14, 2d
    Integrasi PostgreSQL Async                    :done, b2, after b1, 2d
    Integrasi FreeRADIUS & Auth JWT               :done, b3, after b2, 3d

    section 3. Core Features
    Manajemen User & RBAC                         :done, c1, 2025-10-21, 5d
    Sistem Voucher & RADIUS Session               :done, c2, after c1, 5d
    Validasi Fitur Inti (Logic Test)              :done, c3, after c2, 4d

    section 4. Automation & UI
    Script Otomatisasi Mikrotik (Netmiko)         :done, d1, 2025-11-04, 5d
    Setup Frontend Next.js & Tailwind             :done, d2, 2025-11-04, 5d
    Integrasi API Dashboard & Widget              :done, d3, after d2, 4d

    section 5. Observability
    Migrasi TimescaleDB                           :done, e1, 2025-11-18, 5d
    Integrasi Zabbix & Webhook Alert              :done, e2, after e1, 5d
    Optimasi Query & Indexing                     :done, e3, after e2, 5d

    section 6. Enterprise Engines
    Implementasi Rust Engine (NetFlow)            :done, f1, 2025-12-03, 7d
    Implementasi Go Engine (SNMP/CoA)             :done, f2, after f1, 7d

    section 7. Hardening
    Security Audit (SAST/DAST/Trivy)              :done, g1, 2025-12-17, 7d
    Performance Tuning & Load Test                :done, g2, after g1, 7d

    section 8. Finalization
    Implementasi AIOps (Anomaly Detection)        :done, h1, 2026-01-01, 7d
    eBPF Shield Integration                       :done, h2, after h1, 5d
    Final Testing & Documentation (v2.2)          :done, h3, after h2, 5d
```

### Keterangan Fase:
*   **Fase 1-3 (Okt)**: Fokus pada fondasi backend dan logika bisnis RADIUS.
*   **Fase 4 (Nov Awal)**: Fokus pada tampilan (Frontend) dan otomatisasi jaringan.
*   **Fase 5 (Nov Akhir)**: Fokus pada monitoring dan penyimpanan data *time-series*.
*   **Fase 6 (Des Awal)**: Fokus pada performa tinggi dengan *Compiled Languages* (Rust/Go).
*   **Fase 7 (Des Akhir)**: Fokus pada keamanan dan stabilitas sebelum rilis.
*   **Fase 8 (Jan 2026)**: Fokus pada fitur cerdas (AI) dan penyelesaian akhir.
