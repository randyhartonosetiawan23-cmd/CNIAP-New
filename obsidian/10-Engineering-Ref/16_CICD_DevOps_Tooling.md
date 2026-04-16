# Referensi Lengkap Tooling DevOps & CI/CD

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Orkestrator**: GitHub Actions | **IaC**: Terraform & Ansible | **Registry**: GHCR

Dokumen ini adalah cetak biru operasional untuk seluruh pipeline otomatisasi, mulai dari commit kode hingga deployment produksi, dengan standar kualitas dan keamanan tertinggi.

---

## 1. Arsitektur Pipeline CI/CD

### 1.1 Filosofi Pipeline
Pipeline CNIAP dirancang dengan prinsip **"Fail Fast"**. Tahapan yang memakan sumber daya rendah (linting) dijalankan tebih dulu sebelum tahapan berat (E2E testing, build).

```mermaid
graph LR
    A[Push Code] --> B{Pre-Commit Hooks}
    B -- Pass --> C[GitHub Actions Trigger]
    B -- Fail --> D[Reject Commit]
    
    subgraph "CI Pipeline (Parallel Jobs)"
        C --> E[Lint & Static Analysis]
        C --> F[Unit Tests]
        C --> G[Security Scan]
    end
    
    E & F & G --> H{Quality Gate}
    
    H -- Pass --> I[Build Docker Image]
    H -- Fail --> J[Notify Developer]
    
    I --> K[Push to Registry]
    K --> L[Deploy to Staging]
```

---

## 2. GitHub Actions: Konfigurasi Tingkat Lanjut

### 2.1 Caching Strategies (Kunci Kecepatan)
Tanpa caching, pipeline akan lambat karena mengunduh dependensi berulang kali.

#### Python (`uv` Cache)
```yaml
- name: Install uv and deps
  run: curl -LsSf https://astral.sh/uv/install.sh | sh

- name: Restore uv cache
  uses: actions/cache@v4
  with:
    path: /root/.cache/uv
    key: uv-${{ runner.os }}-${{ hashFiles('uv.lock') }}
    restore-keys: |
      uv-${{ runner.os }}-
```

#### Rust (`sccache`)
Menggunakan `sccache` untuk men-cache hasil kompilasi binary Rust.
```yaml
- name: Run sccache-cache
  uses: mozilla-actions/sccache-action@v0.0.4

- name: Build
  env:
    SCCACHE_GHA_ENABLED: "true"
    RUSTC_WRAPPER: "sccache"
  run: cargo build --release
```

### 2.2 Matriks Pengujian
Jalankan tes di berbagai variasi environment secara paralel.
```yaml
strategy:
  matrix:
    python-version: ["3.11", "3.12"]
    database: ["postgres:15", "postgres:16"]
```

---

## 3. Infrastructure as Code (IaC)

Kami tidak mengelola server secara manual ("Pet vs Cattle"). Semua infrastruktur didefinisikan sebagai kode.

### 3.1 Ansible (Konfigurasi Server)
Digunakan untuk *provisioning* VM (menginstal Docker, hardening OS, setup firewall).
*   **Lokasi**: `deployment/ansible/`
*   **Playbook Utama**: `site.yml`

```yaml
# deployment/ansible/roles/docker/tasks/main.yml
- name: Install Docker Engine
  apt:
    name: ["docker-ce", "docker-ce-cli", "containerd.io"]
    state: present

- name: Configure Daemon (Log Rotation)
  copy:
    src: daemon.json
    dest: /etc/docker/daemon.json
  notify: restart docker
```

---

## 4. Keamanan Pipeline (DevSecOps)

Keamanan bukan fase akhir, tapi terintegrasi di setiap langkah (*Shift Left Security*).

### 4.1 Secret Scanning (TruffleHog)
Mencegah kredensial bocor ke repositori publik.
```yaml
- name: TruffleHog OSS
  uses: trufflesecurity/trufflehog@v3.63.0
  with:
    path: ./
    base: ${{ github.event.repository.default_branch }}
    head: HEAD
```

### 4.2 Container Scanning (Trivy)
Memastikan image docker yang akan di-deploy bebas dari CVE Kritis.
```yaml
- name: Run Trivy vulnerability scanner
  uses: aquasecurity/trivy-action@master
  with:
    image-ref: 'ghcr.io/cniap/backend:${{ github.sha }}'
    format: 'table'
    exit-code: '1' # Gagal pipeline jika ada High/Critical
    ignore-unfixed: true
    vuln-type: 'os,library'
    severity: 'CRITICAL,HIGH'
```

---

## 5. Prosedur Deployment & Rollback

### 5.1 Zero-Downtime Deployment
Menggunakan strategi **Rolling Update** via Docker Compose atau Kubernetes.
1.  Service baru dinyalakan (versi `v2`).
2.  Healthcheck memverifikasi `v2` siap menerima trafik.
3.  Load Balancer (Nginx) mengalihkan trafik ke `v2`.
4.  Service `v1` dimatikan secara elegan (*graceful shutdown*).

### 5.2 Mekanisme Rollback Darurat
Jika terjadi kegagalan kritis di produksi:
1.  **Identifikasi**: SRE/DevOps mendeteksi lonjakan error 5xx.
2.  **Perintah Rollback**:
    ```bash
    # Di server produksi
    ./scripts/rollback.sh <versi_sebelumnya>
    # Script ini secara otomatis mengubah tag image di .env dan restart compose
    ```
3.  **Verifikasi**: Cek log dan metrik untuk memastikan kestabilan.

---

## 6. Referensi Eksternal

*   [GitHub Actions Best Practices](https://github.com/sdras/awesome-actions)
*   [Trivy CI Integration](https://aquasecurity.github.io/trivy/v0.18.3/integrations/gitlab-ci/)
*   [Ansible Docker Module](https://docs.ansible.com/ansible/latest/collections/community/docker/docker_container_module.html)
