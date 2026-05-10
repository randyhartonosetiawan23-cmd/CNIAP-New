# Requirements: NAS Management Overhaul

## Introduction

Halaman NAS Management (`/radius/nas`) adalah antarmuka operasional utama NOC untuk mengelola Network Access Server (NAS) dalam platform CNIAP. Berdasarkan audit UI/UX yang telah dilakukan, terdapat sejumlah masalah fungsional, aksesibilitas, dan integrasi lintas-service yang perlu diperbaiki secara menyeluruh.

Scope perbaikan mencakup:
1. **Frontend** — Perbaikan semua bug UI/UX yang ditemukan di audit (10 komponen)
2. **Backend (Python/FastAPI)** — Perbaikan API contract dan endpoint yang relevan
3. **Go Engine** — Integrasi SNMP poller agar data telemetri NAS mengalir ke Redis dan dapat dikonsumsi frontend
4. **Rust Engine** — Integrasi WebSocket event untuk push notifikasi real-time status NAS ke frontend

---

## Glossary

| Term | Definisi |
|------|----------|
| NAS | Network Access Server — perangkat jaringan (router/AP) yang mengirim request autentikasi ke FreeRADIUS |
| CoA | Change of Authorization — mekanisme RADIUS untuk mengubah/memutus sesi aktif (RFC 5176) |
| SNMP | Simple Network Management Protocol — protokol polling telemetri perangkat jaringan |
| Telemetri | Data real-time dari perangkat: CPU, memory, traffic bps, latency, sessions |
| Go Engine | Service Go yang menangani SNMP polling, CoA, dan ZTP |
| Rust Engine | Service Rust yang menangani NetFlow/sFlow, anomaly detection, dan WebSocket push |
| Redis | Cache layer untuk state sharing antar service |
| RabbitMQ | Message broker untuk komunikasi async antar service |
| NOC | Network Operations Center — tim yang mengoperasikan halaman ini |

---

## Requirements

### Requirement 1: NasControlHeader — Perbaikan UX dan Indikator State

**User Story:** Sebagai operator NOC, saya ingin header halaman NAS menampilkan state operasional secara akurat dan semua tombol aksi memiliki label yang jelas, sehingga saya dapat beroperasi dengan cepat tanpa ambiguitas.

#### Acceptance Criteria

1. WHEN operator melihat header, THEN tombol Refresh SHALL menampilkan label teks "Refresh" (bukan hanya ikon) pada layar `sm` ke atas, dan SHALL menampilkan spinner animasi selama proses refresh berlangsung (`isRefreshing === true`).
2. WHEN operator melihat header, THEN tombol Export SHALL menampilkan label teks "Export" pada layar `sm` ke atas.
3. WHEN operator melihat header, THEN tombol Import (batch) SHALL menampilkan label teks "Import" pada layar `sm` ke atas, dan tooltip SHALL berubah menjadi "Batch Import NAS" yang deskriptif.
4. WHEN filter aktif (jumlah filter > 0), THEN tombol "Filter parameters" SHALL menampilkan badge numerik yang menunjukkan jumlah filter yang sedang aktif.
5. WHEN layar berukuran `md` (768px–1024px), THEN search input SHALL menggunakan lebar `md:w-64` sebagai breakpoint tengah antara `w-48` dan `lg:w-80`.
6. WHEN `isRefreshing === true`, THEN ikon Refresh SHALL menampilkan animasi `animate-spin`.

---

### Requirement 2: NasObservabilityGrid — Perbaikan Grid dan Semantik Data

**User Story:** Sebagai operator NOC, saya ingin grid observabilitas menampilkan data yang akurat dan layout yang proporsional di semua ukuran layar, sehingga saya dapat memantau status infrastruktur dengan cepat.

#### Acceptance Criteria

1. WHEN layar berukuran `md` (768px–1024px), THEN grid SHALL menggunakan `md:grid-cols-3` sebagai breakpoint tengah, bukan langsung dari 2 ke 5 kolom.
2. WHEN semua nilai sparkline adalah 0 (data baru load), THEN sparkline SHALL tetap dirender sebagai garis datar di posisi bawah, bukan tidak dirender sama sekali.
3. WHEN widget "System Alerts" ditampilkan, THEN label SHALL diubah menjadi "Degraded Nodes" untuk akurasi semantik, karena nilai yang ditampilkan adalah `stats.degraded` (bukan total alerts).
4. WHEN widget "Total NAS Assets" ditampilkan, THEN SHALL menampilkan sub-info berupa `online/total` (contoh: "12/15 online") di bawah nilai utama.
5. WHEN `trafficChange` bernilai negatif, THEN badge perubahan SHALL menggunakan warna amber (bukan rose) karena penurunan traffic di NOC context bisa normal, bukan selalu kondisi kritis.

---

### Requirement 3: NasFilterPanel — Perbaikan Positioning dan UX

**User Story:** Sebagai operator NOC, saya ingin panel filter dapat dibuka/ditutup dengan benar dan menampilkan hanya site yang relevan, sehingga proses filtering menjadi efisien.

#### Acceptance Criteria

1. WHEN filter panel dibuka, THEN panel SHALL menggunakan `position: fixed` (bukan `absolute`) dengan `top-[80px]` dan `right-0` agar selalu muncul di posisi yang benar terlepas dari scroll state halaman.
2. WHEN filter panel terbuka, THEN menekan tombol `Escape` SHALL menutup panel.
3. WHEN filter panel terbuka, THEN klik di luar area panel SHALL menutup panel (overlay backdrop).
4. WHEN daftar site ditampilkan di filter panel, THEN SHALL hanya menampilkan site yang memiliki minimal 1 NAS terdaftar (filtered by `nasList`).
5. WHEN tidak ada site yang memiliki NAS, THEN section "Network Site" SHALL menampilkan pesan "No sites with registered NAS".
6. WHEN filter aktif diterapkan, THEN tombol "Apply Filters" SHALL tetap berfungsi sebagai tombol tutup panel (karena filter sudah live), namun labelnya SHALL diubah menjadi "Close" untuk menghindari ekspektasi yang salah.

---

### Requirement 4: NasBulkActions — Perbaikan Sticky Positioning

**User Story:** Sebagai operator NOC, saya ingin bulk action bar selalu terlihat di bagian bawah layar saat ada NAS yang dipilih, sehingga saya dapat melakukan aksi batch tanpa perlu scroll.

#### Acceptance Criteria

1. WHEN ada NAS yang dipilih (`selectedCount > 0`), THEN bulk action bar SHALL menggunakan `position: fixed` dengan `bottom-0 left-0 right-0` agar bekerja dengan benar di dalam scroll container.
2. WHEN bulk action bar ditampilkan, THEN SHALL menampilkan jumlah NAS yang akan terpengaruh sebelum aksi "Decommission" dieksekusi (contoh: "Decommission 3 nodes?").
3. WHEN keyboard `Escape` ditekan saat bulk action bar aktif, THEN selection SHALL di-clear dan bulk action bar SHALL disembunyikan.
4. WHEN aksi bulk sedang diproses (`loading === true`), THEN semua tombol aksi SHALL dalam state `disabled` dengan visual feedback yang jelas.

---

### Requirement 5: NasTable — Perbaikan Empty State dan Semantik

**User Story:** Sebagai operator NOC, saya ingin tabel NAS menampilkan pesan yang informatif saat tidak ada data, dan kolom-kolom yang ditampilkan tidak redundan.

#### Acceptance Criteria

1. WHEN `data.length === 0` dan `loading === false`, THEN tabel SHALL menampilkan empty state dengan ikon server, pesan "No NAS registered", dan tombol CTA "Add NAS" yang memanggil `onAddNas`.
2. WHEN `data.length === 0` dan filter aktif, THEN empty state SHALL menampilkan pesan "No NAS matches current filters" dengan tombol "Clear Filters".
3. WHEN kolom "Lock" ditampilkan, THEN SHALL dihapus karena redundan dengan kolom "Status" yang sudah menampilkan state enabled/disabled.
4. WHEN nilai traffic ditampilkan di kolom "Traffic (In/Out)", THEN satuan SHALL menggunakan `Gbps` (bukan `Gb`) dan `Mbps` (bukan `Mb`) sesuai konvensi networking.
5. WHEN baris NAS dapat diklik untuk membuka detail, THEN SHALL ada visual cue berupa ikon `ExternalLink` kecil di sebelah nama NAS yang muncul saat hover, bukan hanya perubahan warna teks.
6. WHEN `hidePagination === true`, THEN page size selector (Show 10/20/50/100) SHALL tidak dirender di footer, karena tidak relevan tanpa navigasi halaman.

---

### Requirement 6: NasDetailModal — Perbaikan Modal dan Tab

**User Story:** Sebagai operator NOC, saya ingin modal detail NAS dapat menampilkan informasi diagnostik dengan benar di semua ukuran layar dan tab navigasi yang tidak ambigu.

#### Acceptance Criteria

1. WHEN modal detail dibuka, THEN modal SHALL menggunakan `max-h-[90vh]` dengan `overflow-hidden` agar tidak terpotong di layar dengan tinggi < 700px.
2. WHEN tab "Network Analytics" dan "Operational Logs" ditampilkan di sidebar, THEN keduanya SHALL menggunakan ikon yang berbeda — "Network Analytics" menggunakan `IconChartLine` dan "Operational Logs" menggunakan `IconClipboardList`.
3. WHEN `nas?.id` adalah `undefined` atau `0`, THEN hook `useNasAnalytics` SHALL tidak melakukan fetch (guard `enabled: !!nas?.id`).
4. WHEN title bar modal menampilkan `cursor-move`, THEN SHALL dihapus karena modal tidak dapat di-drag (misleading affordance).
5. WHEN tab "Operational Logs" sedang loading, THEN SHALL menampilkan skeleton loader, bukan area kosong.
6. WHEN status bar di bawah modal menampilkan "Registry state: Synchronized", THEN indikator pulse SHALL hanya aktif jika `nas.is_online === true`, bukan selalu aktif.

---

### Requirement 7: NasRegistrationModal — Perbaikan Form dan Semantik Tombol

**User Story:** Sebagai operator NOC, saya ingin form registrasi NAS memiliki semantik tombol yang intuitif dan tidak kehilangan data saat modal ditutup tanpa sengaja.

#### Acceptance Criteria

1. WHEN tombol aksi di footer modal ditampilkan, THEN urutan dan label SHALL diubah menjadi: "Cancel" (tutup tanpa simpan) | "Apply" (simpan tanpa tutup) | "OK" (simpan dan tutup) — sesuai konvensi standar dialog.
2. WHEN pengguna mengklik "Cancel" atau tombol X saat ada perubahan yang belum disimpan (`formData !== initialData`), THEN SHALL menampilkan konfirmasi "Discard unsaved changes?" sebelum menutup modal.
3. WHEN `useEffect` untuk reset tab dipanggil, THEN SHALL digabung menjadi satu `useEffect` tunggal yang menangani semua reset saat `isOpen` berubah, menghilangkan race condition dari dua `useEffect` terpisah.
4. WHEN dropdown "Vendor Profile" ditampilkan, THEN SHALL mencakup semua vendor dari `STANDARD_VENDORS` array termasuk `hp` (HP/Aruba) dan `fortinet` yang saat ini hilang dari SelectItem.
5. WHEN pengguna memilih "Manual entry" lalu kembali ke vendor standar, THEN input custom type SHALL di-clear dan `isCustomType` SHALL di-set ke `false`.
6. WHEN title bar modal menampilkan `cursor-move`, THEN SHALL dihapus (sama seperti NasDetailModal).

---

### Requirement 8: NasImportModal — Perbaikan Drag-and-Drop dan State

**User Story:** Sebagai operator NOC, saya ingin dapat melakukan drag-and-drop file ke area upload dan state modal ter-reset dengan benar setelah operasi selesai.

#### Acceptance Criteria

1. WHEN pengguna melakukan drag file ke area upload, THEN area SHALL merespons dengan visual feedback (border berubah warna, background berubah) menggunakan event handler `onDragOver`, `onDragEnter`, `onDragLeave`, dan `onDrop`.
2. WHEN file di-drop ke area upload, THEN SHALL divalidasi format (hanya `.csv` dan `.xlsx`) dan jika valid SHALL di-set sebagai file yang dipilih.
3. WHEN import berhasil dan pengguna kembali ke tab import, THEN file SHALL di-reset ke `null` agar pengguna tidak bisa re-upload file yang sama secara tidak sengaja.
4. WHEN modal ditutup setelah import, THEN semua state lokal (file, result, activeTab) SHALL di-reset ke nilai default.
5. WHEN `activeTab` state dikelola, THEN SHALL menggunakan hook `useTabs` yang konsisten dengan modal lain, bukan state lokal terpisah.

---

### Requirement 9: NasMonitoringPanel — Migrasi Icon Library

**User Story:** Sebagai developer, saya ingin semua komponen NAS menggunakan icon library yang konsisten (`@tabler/icons-react`) sehingga tidak ada dependency duplikat dan bundle size tetap optimal.

#### Acceptance Criteria

1. WHEN `NasMonitoringPanel` dirender, THEN SHALL menggunakan ikon dari `@tabler/icons-react` (bukan `lucide-react`) untuk semua ikon: `Activity → IconActivity`, `Zap → IconBolt`, `Server → IconServer`, `Shield → IconShield`, `Database → IconDatabase`, `Network → IconNetwork`.
2. WHEN `lucide-react` tidak lagi digunakan di komponen NAS manapun, THEN import `lucide-react` SHALL dihapus dari semua file di direktori `nas/`.
3. WHEN ikon diganti, THEN ukuran dan styling SHALL tetap identik dengan implementasi sebelumnya.

---

### Requirement 10: Integrasi Go Engine — SNMP Telemetri ke Redis

**User Story:** Sebagai operator NOC, saya ingin data telemetri real-time (CPU, memory, traffic bps, latency) dari NAS ditampilkan di halaman NAS Management dengan akurasi tinggi, bukan hanya data statis dari database.

#### Acceptance Criteria

1. WHEN Go Engine SNMP Poller berjalan, THEN SHALL membaca daftar NAS aktif dari Redis key `nas:active:list` (Set berisi NAS IDs) yang dipopulasi oleh backend Python saat NAS dibuat/diupdate.
2. WHEN Go Engine berhasil polling SNMP ke NAS, THEN SHALL menulis hasil ke Redis Hash `telemetry:nas:{id}:state` dengan field: `status`, `in_bps`, `out_bps`, `latency_ms`, `cpu_percent`, `memory_percent`, `uptime`, `last_seen`.
3. WHEN Go Engine selesai polling satu siklus, THEN SHALL mempublikasikan pesan ke RabbitMQ queue `go.telemetry.nas.update` dengan payload `{nas_id, timestamp, metrics}` agar backend Python dapat mengupdate database.
4. WHEN backend Python menerima pesan dari `go.telemetry.nas.update`, THEN SHALL mengupdate field telemetri di tabel `nas` (atau `device_status`) di database.
5. WHEN frontend melakukan fetch `/radius/nas`, THEN backend SHALL menggabungkan data statis NAS dari database dengan data telemetri terbaru dari Redis sebelum mengembalikan response `NasRead`.
6. WHEN NAS tidak dapat di-poll SNMP (timeout/unreachable), THEN Go Engine SHALL menulis `status: "offline"` ke Redis dan `latency_ms: null` agar frontend dapat menampilkan status yang akurat.
7. WHEN interval polling SNMP dikonfigurasi, THEN SHALL default ke 10 detik dan dapat dikonfigurasi via environment variable `SNMP_POLL_INTERVAL`.

---

### Requirement 11: Integrasi Rust Engine — WebSocket Push Notifikasi NAS

**User Story:** Sebagai operator NOC, saya ingin menerima notifikasi real-time di halaman NAS Management ketika ada perubahan status NAS (online/offline/degraded) tanpa harus menunggu polling 5 detik, sehingga respons insiden lebih cepat.

#### Acceptance Criteria

1. WHEN Rust Engine mendeteksi perubahan status NAS (dari Go Engine via RabbitMQ), THEN SHALL mem-broadcast event `NasStatusChange` via WebSocket ke semua client yang terkoneksi.
2. WHEN frontend NasPage terkoneksi ke WebSocket Rust Engine (`ws://rust-engine:8090/ws/events`), THEN SHALL subscribe ke event type `NasStatusChange`.
3. WHEN frontend menerima event `NasStatusChange`, THEN SHALL mengupdate state `nasList` secara optimistic (update item yang berubah tanpa full refetch) untuk mengurangi latency visual.
4. WHEN WebSocket terputus, THEN frontend SHALL melakukan reconnect otomatis dengan exponential backoff (1s, 2s, 4s, max 30s).
5. WHEN WebSocket tidak tersedia (Rust Engine down), THEN frontend SHALL fallback ke polling 5 detik yang sudah ada tanpa error yang terlihat oleh pengguna.
6. WHEN event `NasStatusChange` diterima dengan `status: "offline"`, THEN SHALL memicu toast notifikasi dengan severity "warning" yang menampilkan nama NAS dan waktu kejadian.

---

### Requirement 12: Backend — Endpoint Diagnostik dan Telemetri NAS

**User Story:** Sebagai operator NOC, saya ingin endpoint `/radius/nas/{id}/diagnostics` mengembalikan data yang lengkap dan akurat untuk ditampilkan di tab "Operational Overview" modal detail NAS.

#### Acceptance Criteria

1. WHEN endpoint `GET /radius/nas/{id}/diagnostics` dipanggil, THEN SHALL mengembalikan data gabungan dari: database (konfigurasi statis), Redis (telemetri real-time dari Go Engine), dan TimescaleDB (trend historis dari Rust Engine).
2. WHEN data telemetri Redis tidak tersedia untuk NAS tertentu, THEN endpoint SHALL mengembalikan field telemetri dengan nilai `null` (bukan error 500).
3. WHEN endpoint `GET /radius/nas` (list) dipanggil, THEN SHALL menyertakan field telemetri terbaru (`is_online`, `latency_ms`, `traffic_in_bps`, `traffic_out_bps`, `active_sessions`) yang diambil dari Redis secara batch (bukan N+1 query).
4. WHEN NAS baru dibuat via `POST /radius/nas`, THEN backend SHALL menambahkan NAS ID ke Redis Set `nas:active:list` dan menulis metadata awal ke `nas:meta:{id}` (berisi `ip`, `community`, `snmp_version`) agar Go Engine dapat segera mulai polling.
5. WHEN NAS dihapus via `DELETE /radius/nas/{id}`, THEN backend SHALL menghapus NAS ID dari Redis Set `nas:active:list` dan menghapus key `telemetry:nas:{id}:state` dan `nas:meta:{id}`.
