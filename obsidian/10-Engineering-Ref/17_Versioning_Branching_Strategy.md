# Referensi Strategi Versioning & Branching

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Strategi Versi**: Semantic Versioning (SemVer 2.0.0)
> **Strategi Branch**: Trunk-Based Development (Simplified GitFlow)
> **Otomasi**: Conventional Commits + `semantic-release`

Dokumen ini mengatur bagaimana versi rilis diberi nomor, bagaimana alur kerja cabang Git dikelola, dan bagaimana proses rilis diotomatisasi.

---

## 1. Semantic Versioning (SemVer) Mendalam

Format: `MAJOR.MINOR.PATCH` (contoh: `1.4.2`)

### 1.1 Aturan Kenaikan Versi
| Komponen | Kapan Dinaikkan | Contoh Perubahan |
| :--- | :--- | :--- |
| **MAJOR** | Perubahan API yang **tidak kompatibel** (breaking change). | Mengubah format response API. |
| **MINOR** | Penambahan fitur baru yang **kompatibel**. | Menambahkan endpoint baru. |
| **PATCH** | Perbaikan bug yang **kompatibel**. | Memperbaiki error di fungsi kalkulasi. |

### 1.2 Penanda Pre-release & Build
*   **Pre-release**: `1.0.0-alpha.1`, `1.0.0-beta.2`, `1.0.0-rc.1`
*   **Build Metadata** (tidak mempengaruhi urutan): `1.0.0+build.20260104.sha.a1b2c3d`

---

## 2. Konvensi Pesan Commit (Conventional Commits)

Kami mengikuti standar [Conventional Commits 1.0.0](https://www.conventionalcommits.org/) untuk mengotomatisasi pembuatan CHANGELOG dan penentuan versi.

### 2.1 Format
```
<type>(<scope>): <deskripsi singkat>

[body opsional]

[footer opsional]
```

### 2.2 Tipe Commit Standar
| Tipe | Arti | Dampak SemVer |
| :--- | :--- | :--- |
| `feat` | Fitur baru | MINOR |
| `fix` | Perbaikan bug | PATCH |
| `docs` | Perubahan dokumentasi | - |
| `style` | Formatting (bukan CSS) | - |
| `refactor` | Refaktor kode (tanpa fitur/bug) | - |
| `perf` | Peningkatan performa | PATCH |
| `test` | Menambah/memperbaiki tes | - |
| `chore` | Pemeliharaan (deps, CI) | - |
| `ci` | Perubahan konfigurasi CI | - |
| **`BREAKING CHANGE:`** | (di footer) Perubahan tidak kompatibel | **MAJOR** |

### 2.3 Contoh Commit Lengkap
```
feat(billing): implement batch voucher generation

Added a new service method generateBatch that creates multiple vouchers 
in a single database transaction for improved performance.

Closes #123

BREAKING CHANGE: removed deprecated `createSingle` endpoint, use `create` instead.
```

---

## 3. Strategi Branching: Trunk-Based Development

### 3.1 Branch Utama
| Branch | Tujuan | Aturan |
| :--- | :--- | :--- |
| **`main`** | Kode siap produksi. | **Protected**. Hanya menerima merge dari PR yang lolos CI. Menjalankan deploy otomatis ke Staging. |
| **`release/v*`** | (Opsional) Cabang rilis jangka panjang untuk support LTS. | Di-branch dari `main`, hanya untuk hotfix. |

### 3.2 Branch Sementara (Short-Lived)
| Pola Nama | Tujuan | Durasi |
| :--- | :--- | :--- |
| `feat/<nama>` | Pengembangan fitur | 1-2 minggu maks |
| `fix/<nama>` | Perbaikan bug non-kritis | 1-3 hari maks |
| `hotfix/<nama>` | Perbaikan bug **kritis** di produksi | Secepatnya! |
| `chore/<nama>` | Tugas non-fungsional | 1 minggu maks |

---

## 4. Otomasi Rilis dengan `semantic-release`

Kami menggunakan `semantic-release` untuk sepenuhnya mengotomatisasi:
1.  Penentuan nomor versi berdasarkan commit.
2.  Pembuatan Git Tag.
3.  Generasi CHANGELOG.md.
4.  Publikasi ke GitHub Releases.

### 4.1 Konfigurasi (`.releaserc.json`)
```json
{
  "branches": ["main"],
  "plugins": [
    "@semantic-release/commit-analyzer",
    "@semantic-release/release-notes-generator",
    ["@semantic-release/changelog", { "changelogFile": "CHANGELOG.md" }],
    ["@semantic-release/git", {
      "assets": ["CHANGELOG.md", "package.json"],
      "message": "chore(release): ${nextRelease.version}\n\n${NextRelease.notes}"
    }],
    "@semantic-release/github"
  ]
}
```

### 4.2 Alur Kerja di CI (GitHub Actions)
```yaml
jobs:
  release:
    runs-on: ubuntu-latest
    needs: [test, lint, security]
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
      - run: pnpm dlx semantic-release
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

---

## 5. Aturan CHANGELOG.md

CHANGELOG harus mengikuti format [Keep a Changelog](https://keepachangelog.com/).

### Struktur
```markdown
# Changelog

## [1.5.0] - 2026-01-10
### Added
- Fitur A (#123)

### Fixed
- Bug B (#124)

### Changed
- Mengubah perilaku C (#125)

### Deprecated
- Endpoint D sudah usang, akan dihapus di v2.0.0

### Removed
- Menghapus fitur E

### Security
- Menutup kerentanan CVE-XXXX-YYYY
```

---

## 6. Referensi Eksternal

*   [Semantic Versioning 2.0.0](https://semver.org/)
*   [Conventional Commits](https://www.conventionalcommits.org/)
*   [semantic-release](https://github.com/semantic-release/semantic-release)
*   [Keep a Changelog](https://keepachangelog.com/)
