# Analisis Teknis Sistem Import & Template RADIUS Users (CNIAP Enterprise v1.0.0-RC1)

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

Dokumen ini menyajikan analisis mendalam mengenai arsitektur, implementasi, serta spesifikasi sistem **Bulk User Import** dan **Download Template** pada halaman RADIUS Users (`/radius/users`) sistem CNIAP Enterprise.

---

## 1. Arsitektur End-to-End (6-Layer Compliance)

Sistem import dan template RADIUS User dirancang dengan kepatuhan penuh terhadap **Triad Architecture L7** dan standard keamanan **OWASP**:

```mermaid
graph TD
    UI[Vite/React UI: UserImportModal] -- 1. Request Template (format=xlsx/csv) --> Router[FastAPI Router: /users/import/template]
    Router -- 2. Generate Binary Bytes --> ImportService[ImportService app/domains/radius/services/import_service.py]
    UI -- 3. Download Binary Blob (MIME Handled) --> LocalExcel[Excel / LibreOffice]
    
    UI -- 4. Upload File (.xlsx/.csv) --> ImportRouter[FastAPI Router: /users/import]
    ImportRouter -- 5. Batch Row Processing --> ImportService
    ImportService -- 6. DB Transaction Commit --> DB[(PostgreSQL / TimescaleDB)]
```

### Penyelarasan Layer 6-Analisis:
1. **Layer 1 (Architecture):** Logika UI dipisahkan secara ketat menggunakan Vite/React Client Component (`UserImportModal.tsx`) dan diproses sepenuhnya di FastAPI Backend Router (`router.py`) menggunakan `ImportService`.
2. **Layer 2 (Integration):** Integrasi mulus antara Client HTTP Client (`apiFetch`) ↔ API Gateway/FastAPI ↔ PostgreSQL (mengupdate tabel `radcheck`, `radusergroup`, dan `radius_user_metadata`).
3. **Layer 3 (Functional):** Fitur ini aktif sepenuhnya secara end-to-end, mendukung format **CSV** dan **XLSX**.
4. **Layer 4 (Redundancy):** Menggunakan pipeline pemrosesan baris tunggal (`_process_user_rows`) untuk menangani file CSV maupun XLSX guna menghindari duplikasi kode.
5. **Layer 5 (Consistency):** Struktur skema dan parameter validasi memiliki paritas penuh dengan fitur `NasImportModal` guna menjaga konsistensi antarmuka pengguna (WinBox-UX).
6. **Layer 6 (Scalability):** Pemrosesan menggunakan batch processing, isolasi error per baris, pembatasan pelaporan error maksimal 100 baris pertama untuk menghemat memori, serta perlindungan duplikasi otomatis.

---

## 2. Struktur Data & Spesifikasi Template

Sistem mendukung import data menggunakan file **CSV** maupun **Microsoft Excel (XLSX)** dengan struktur kolom yang identik.

### A. Kolom Wajib (Required Fields)

| Nama Kolom | Tipe Data | Deskripsi | Aturan Validasi |
| :--- | :--- | :--- | :--- |
| `username` | String | Identitas unik user RADIUS | Wajib diisi, tidak boleh duplikat (tergantung opsi perlindungan integritas). |
| `password` | String | Kredensial autentikasi user | Wajib diisi. Disimpan aman sebagai `SecretStr` di backend. |

### B. Kolom Opsional (Optional Fields & Policy Overrides)

| Nama Kolom | Tipe Data | Deskripsi | Aturan & Nilai Default |
| :--- | :--- | :--- | :--- |
| `full_name` | String | Nama lengkap pengguna | Opsional, disimpan pada metadata. |
| `groups` | String | Daftar grup/profil RADIUS | Dipisahkan koma untuk multiple groups, contoh: `mahasiswa` atau `mahasiswa,premium`. |
| `comment` | String | Catatan administrator | Opsional, untuk audit trail internal. |
| `is_active` | Boolean | Status aktifasi akun | Default `true`. Nilai penolak: `false`, `0`, `no`, `disabled`, `inactive`. |
| `bandwidth_limit_kbps` | Integer | Batas kecepatan download (QoS) | Opsional (dalam satuan Kbps). Contoh: `10240` (10 Mbps). |
| `upload_limit_kbps` | Integer | Batas kecepatan upload (QoS) | Opsional (dalam satuan Kbps). Contoh: `5120` (5 Mbps). |
| `data_quota_mb` | Integer | Kuota volume data total | Opsional (dalam satuan MB). Contoh: `50000` (50 GB). |
| `time_quota_hours` | Integer | Kuota durasi waktu aktif | Opsional (dalam satuan jam). Contoh: `720`. |

---

## 3. Analisis Backend (FastAPI & Python)

Kode backend diimplementasikan di:
* Router: `backend/app/domains/radius/router.py`
* Service: `backend/app/domains/radius/services/import_service.py`

### A. Endpoint Pembuatan Template (`/users/import/template`)
Didesain defensif menggunakan `response_class=Response` untuk memastikan integritas file binary:
```python
@router.get(
    "/users/import/template",
    summary="Download Import Template (CSV/XLSX)",
    dependencies=[Depends(deps.PermissionChecker(Permission.RADIUS_READ))],
    response_class=Response,
)
async def get_import_template(
    format: Literal["csv", "xlsx"] = "xlsx",
) -> Any:
    ...
    if format == "xlsx":
        content = import_service.generate_sample_xlsx()
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = "user_import_template.xlsx"
    else:
        content = import_service.generate_sample_csv()
        media_type = "text/csv"
        filename = "user_import_template.csv"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
```

### B. Mekanisme Pemrosesan Import (`/users/import`)
Proses import mendeteksi ekstensi file (`.xlsx` atau `.csv`) secara otomatis:
* **CSV:** Dibaca menggunakan standard library `csv.DictReader` dengan encoding UTF-8.
* **XLSX:** Dibaca menggunakan pustaka `openpyxl` secara efisien (`data_only=True` untuk mengevaluasi rumus formula).

Pencegahan duplikasi ditangani secara elegan melalui parameter `skip_duplicates`:
```python
if await radius_service.user_exists(session, username):
    if skip_duplicates:
        skipped += 1
        continue
    # Jika skip_duplicates=False, baris ini ditandai error
```

---

## 4. Analisis Frontend (Vite & React 19)

Kode frontend diimplementasikan di:
* Modal Dialog: `frontend/src/components/features/radius/users/UserImportModal.tsx`
* API Client Fetcher: `frontend/src/services/radius-api.ts`

### A. Solusi Masalah Binary Corruption
Sebelumnya terdapat isu di mana file template `.xlsx` yang diunduh mengalami kerusakan (corrupted) karena response parser default membungkus data binary dalam format JSON atau memotong metadata MIME. 

Masalah ini diselesaikan di `radius-api.ts` menggunakan pembacaan **ArrayBuffer** secara mentah untuk menjaga fidelitas binary sebelum direkonstruksi ke dalam `Blob`:

```typescript
export async function getUserImportTemplate(format: 'csv' | 'xlsx' = 'xlsx') {
    const { apiFetch } = await import('@/lib/api-client');

    const rawBlob = await apiFetch<Blob>(`/radius/users/import/template?format=${format}`, {
        responseType: 'blob'
    });

    // Menggunakan ArrayBuffer untuk fidelitas binary maksimum (mencegah MIME stripping)
    const buffer = await rawBlob.arrayBuffer();
    const mimeType = format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8';
    const blob = new Blob([buffer], { type: mimeType });

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `user_import_template.${format}`;
    document.body.appendChild(a);
    a.click();

    // Delay pencabutan URL objek untuk kompatibilitas browser
    setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }, 150);
}
```

### B. Komponen UX Modern (WinBox Aesthetic)
Antarmuka modal di `UserImportModal.tsx` didesain dengan estetika premium minimalis:
* **Folder Tab Geometry:** Tab navigasi yang konsisten antara tab **Bulk Import** dan **Registry Export** (tanpa duplikasi state).
* **Drag-and-Drop Area:** Interaksi dinamis dengan hover effects, visual states untuk drag states (berubah warna menjadi *emerald* ketika file valid terdeteksi).
* **Detailed Provisioning Report:** Menampilkan ringkasan hasil berupa total baris diproses, jumlah baris berhasil diaktifkan, jumlah dilewati (skipped), dan jumlah gagal (failed) lengkap dengan detail tabel exception per baris dan nomor baris Excel.

---

## 5. Ringkasan Keamanan & Kepatuhan Audit
* **OWASP A01 (Broken Access Control):** Endpoint import diproteksi menggunakan permission checker `Permission.RADIUS_WRITE`, sedangkan endpoint template diproteksi dengan `Permission.RADIUS_READ`.
* **OWASP A09 (Security Logging and Monitoring):** Setiap aksi import memicu pencatatan audit log mendalam via `audit_service.log_action` yang menyimpan informasi IP address admin, nama file yang diunggah, jumlah record, dan status eksekusi.
* **Sensitive Data Protection:** Dalam proses export registry, password autentikasi disensor/di-exclude sepenuhnya demi menjaga kepatuhan privasi data kredensial.

---

## 6. Resolusi Bug: Trailing Slash & CSP Redirect Block (2026-05-19)

### Masalah (Root Cause):
- Route sebelumnya didefinisikan dengan trailing slash pada backend (`/users/import/template/` dan `/nas/import/template/`).
- Ketika proxy rewrite mencocokkan path dinamis `:path*`, server menormalisasi dan menghapus trailing slash saat melakukan proxy forwarding ke container backend (`http://backend:8000`).
- FastAPI mendeteksi ketidakcocokan trailing slash, lalu memicu **307 Temporary Redirect** kembali ke URL berslash absolute (`http://backend:8000/...`).
- Browser memblokir redirect absolute HTTP (`http://backend:8000`) karena melanggar aturan **Content-Security-Policy (CSP)** `connect-src 'self' wss: https:`, sehingga memicu error `"Failed to retrieve template manifest"`.

### Resolusi (Fix):
1. **Backend Route Path:** Dihapus trailing slash dari definisi route di `radius/router.py`:
   - `@router.get("/nas/import/template", ...)`
   - `@router.get("/users/import/template", ...)`
2. **Frontend Service Fetch:** Dihapus trailing slash dari request URL di `radius-api.ts`:
   - `apiFetch<Blob>('/radius/nas/import/template?format=...')`
   - `apiFetch<Blob>('/radius/users/import/template?format=...')`
3. **Integration Tests:** Menyesuaikan endpoint assertion di `test_radius.py` tanpa trailing slash.
4. **Hasil:** Request dicocokkan secara instan oleh router backend, mengembalikan **200 OK** secara langsung tanpa redirect HTTP 307 internal, sehingga CSP browser tetap terjaga dengan aman dan file template dapat diunduh tanpa korupsi.
