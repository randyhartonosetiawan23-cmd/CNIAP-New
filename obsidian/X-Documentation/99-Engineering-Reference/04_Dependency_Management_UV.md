# Referensi Tata Kelola Dependensi & Toolchain

> **Versi Dokumen**: 2.0.0 (Deepened) | **Pembaruan Terakhir**: Januari 2026
> **Alat Utama**: `uv` (Astral) | **Fokus**: Supply Chain Security & Performance

Dokumen ini menjelaskan prosedur ketat pengelolaan siklus hidup perangkat lunak (SDLC) terkait pustaka pihak ketiga dan manajemen toolchain di CNIAP.

---

## 1. Keamanan Rantai Pasok (Supply Chain Security)

Ketergantungan pada library eksternal adalah salah satu vektor serangan terbesar. CNIAP menerapkan strategi **Zero Trust Dependencies**.

### 1.1 Verifikasi Integritas
Setiap instalasi melalui `uv` WAJIB memverifikasi hash paket terhadap `uv.lock`. Jangan pernah menggunakan `--no-verify-hashes` di lingkungan produksi.

### 1.2 SBOM (Software Bill of Materials)
Kami menghasilkan SBOM untuk setiap rilis produksi guna melacak semua komponen yang digunakan.
```bash
# Menghasilkan SBOM dalam format CycloneDX (memerlukan plugin)
uv export --format cyclonedx --output sbom.json
```

---

## 2. Manajemen Toolchain Python dengan `uv`

`uv` tidak hanya mengelola library, tapi juga versi Python itu sendiri, menjamin konsistensi di seluruh mesin developer dan server.

### Mengunci Versi Runtime Proyek
```bash
# Mengunduh dan menetapkan versi Python spesifik untuk proyek
uv python install 3.12.8
uv python pin 3.12.8
```
Ini menciptakan file `.python-version` yang dibaca oleh sistem.

---

## 3. Strategi Resolusi Dependensi

### 3.1 Version Pinning vs Range
*   **Aplikasi (App)**: Gunakan versi eksak di `uv.lock` (reproducible).
*   **Library (Internal)**: Gunakan rentang versi yang fleksibel (misal: `fastapi>=0.110.0,<0.116.0`) di `pyproject.toml`.

### 3.2 Override Dependensi (Emergency)
Jika ditemukan bug kritis pada dependensi transitif (dependensi dari dependensi), gunakan fitur `overrides`.
```toml
# pyproject.toml
[tool.uv]
override-dependencies = [
    "starlette==0.41.3", # Paksa versi ini meskipun dependensi lain minta versi lama
]
```

---

## 4. Workspaces: Manajemen Proyek Monorepo

Jika proyek berkembang menjadi monorepo (misal: backend + worker), gunakan fitur workspace.

```toml
# pyproject.toml (Root)
[tool.uv.workspace]
members = ["libs/common", "apps/api", "apps/worker"]
```

### Keuntungan Workspace
*   **Shared Lock File**: Hanya satu `uv.lock` untuk seluruh proyek, menjamin konsistensi versi antar modul.
*   **Local Link**: Perubahan di `libs/common` langsung terlihat di `apps/api` tanpa perlu `reinstall`.

---

## 5. Pemeliharaan & Higiene Dependensi

### 5.1 Menemukan Dependensi "Zat Besi" (Unused)
Hindari bloatware. Hapus library yang tidak lagi digunakan.
```bash
# Gunakan pip-check-reqs atau deptree untuk analisa manual
uv run pip-extra-reqs app/
```

### 5.2 Strategi Update Terjadwal
Setiap hari Senin, tim DevOps menjalankan audit:
1.  `uv lock --upgrade`: Update ke versi terbaru yang diizinkan rentang.
2.  `uv run pytest`: Verifikasi tidak ada breaking changes.
3.  `pip-audit`: Scan untuk CVE baru.

---

## 6. Penanganan Konflik Resolusi

Jika `uv lock` gagal karena konflik versi:
1.  Gunakan `uv tree` untuk melihat siapa yang meminta versi yang bertabrakan.
2.  Pertimbangkan untuk meng-update parent library.
3.  Gunakan `tool.uv.overrides` hanya sebagai solusi sementara.

---

## 7. Referensi Eksternal

*   [UV Performance Benchmarks](https://astral.sh/blog/uv-unified-python-packaging)
*   [Supply Chain Security for Python](https://packaging.python.org/en/latest/guides/index-mirrors-and-caches/)
*   [Cyclonedx Tooling](https://cyclonedx.org/tool-center/)
