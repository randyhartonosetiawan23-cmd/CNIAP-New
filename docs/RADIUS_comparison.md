# Perbandingan Arsitektur RADIUS — Ringkasan & Rekomendasi

Tanggal: 2026-05-12

Tujuan dokumen:
- Menjelaskan perbedaan implementasi RADIUS/NAS pada proyek ini (selanjutnya: "CNIAP") dibandingkan beberapa solusi populer: FreeRADIUS murni, radiusdesk, daloRADIUS, MikroTik User Manager (UM), dan solusi enterprise (contoh: Cisco ISE / Radiator / PacketFence).
- Sajikan matriks fitur, tradeoffs, kelebihan/kekurangan, dan rekomendasi keputusan operasional.

Ringkasan singkat:
- CNIAP: NMS/RADIUS modern untuk operator — integrasi realtime (WS + Redis + Zabbix), CoA orchestration via RabbitMQ → Go engine, analytics rollups, dan direct SQL CRUD ke tabel FreeRADIUS.
- FreeRADIUS: Server RADIUS murni (RFC), cepat dan stabil; tidak menyediakan UI/monitoring out-of-the-box.
- radiusdesk/daloRADIUS: Web UI untuk user management/billing; cocok untuk SMB/mid-size, fitur NOC terbatas.
- MikroTik UM: Vendor-locked, optimal untuk hotspot MikroTik.
- Enterprise (Cisco ISE/Radiator/PacketFence): Feature-rich, SLA & policy engine, berbayar.

1) Matriks Fitur (komparatif)

| Kategori | CNIAP (repo) | FreeRADIUS (murni) | radiusdesk / daloRADIUS | MikroTik UM | Enterprise (Cisco ISE, Radiator) |
|---|---:|---:|---:|---:|---:|
| User CRUD (radcheck/radreply) | ✓ (direct SQL + atomic services) | ✓ (server-only, no UI) | ✓ (UI-first) | ✓ (integrated) | ✓ (advanced) |
| Bulk import / CSV / Vouchers | ✓ (bulk_create, export) | ✗ | ✓ | ✗ | ✓ |
| CoA / Disconnect orchestration | ✓ (Python -> RabbitMQ -> Go engine) | ✓ (native) | Limited | Limited | ✓ (advanced) |
| Telemetry / Real-time NOC UI | ✓ (Zabbix + Redis + WS) | ✗ | ✗ | ✗ | ✓ (usually) |
| Analytics / radacct rollups | ✓ (materialized views, fallback) | ✗ (raw stores) | ✓ (reporting) | ✗ | ✓ (BI-grade) |
| Vendor-specific attribute mapping | ✓ (mikrotik/unifi support) | manual config | limited | vendor-native | extensive |
| Audit & CoA logging | ✓ (CoA audit) | depends | limited | limited | ✓ |
| Deployment complexity | High (many components) | Low (server only) | Low-Medium | Low | High (but vendor-managed) |
| Licensing | OSS (repo) | GPLv2 | OSS | Proprietary/RouterOS | Commercial |

2) Tradeoffs penting

- Kompleksitas operasi vs. fitur: CNIAP menambahkan banyak komponen (RabbitMQ, Go-engine, Redis, Zabbix, materialized views). Hasilnya: fitur operasional dan skalabilitas baik, tetapi Opex & SRE burden meningkat.
- Direct DB manipulation (RadCheck/Reply) memberi kontrol penuh, atomic transactions, dan fitur seperti bulk import — tetapi mengikat aplikasi ke skema FreeRADIUS (migrasi/compatibility risk).
- Memisahkan eksekusi CoA ke Go-engine via message-bus meningkatkan throughput dan keamanan (isolasi I/O), namun menambah titik observasi dan kebutuhan runbook untuk reliabilitas.
- Open-source NMS (radiusdesk/daloRADIUS) lebih mudah setup untuk billing/basic user management, tetapi tidak siap untuk NOC-grade telemetry dan orchestration.

3) Kelebihan & Kekurangan (per solusi)

- CNIAP (repo)
  - Kelebihan: Full NOC features; CoA orchestration auditable; analytics for large radacct; vendor attribute handling; real-time UI.
  - Kekurangan: Deployment & operasi kompleks; lebih banyak surface area for failures; secret lifecycle & testing gaps perlu perbaikan.

- FreeRADIUS (murni)
  - Kelebihan: Robust, RFC-complete, performa tinggi.
  - Kekurangan: Tidak ada manajemen UI/analytics — butuh tool tambahan.

- radiusdesk / daloRADIUS
  - Kelebihan: Cepat deploy untuk user/billing; UI sederhana.
  - Kekurangan: Kurang telemetri/CoA orchestration untuk operator besar.

- MikroTik User Manager
  - Kelebihan: Mudah untuk ekosistem MikroTik.
  - Kekurangan: Vendor-locked, tidak ideal multi-vendor.

- Enterprise (Cisco ISE, Radiator, PacketFence)
  - Kelebihan: Policy engines, HA, support SLA, advanced integrations.
  - Kekurangan: Biaya tinggi, lisensi, potensi vendor lock-in.

4) Apakah CNIAP mencapai tujuannya?
- Secara fungsional: Ya — fitur inti tercapai (manajemen user/NAS; CoA orchestration; telemetry; analytics). Evidence: `radius_service.py`, `radius_coa_service.py`, `nas_service.py`, dan `frontend/src/app/radius/nas/page.tsx`.
- Area yang belum sempurna:
  - Security hardening terutama secret rotation & runtime secret storage (audit disarankan).
  - Test coverage gap pada beberapa jalur kritikal (lihat `coverage.json`).
  - Operational runbook & deployment manifests untuk semua subsistem perlu tersusun.

5) Rekomendasi Tindakan Prioritas (konkrit)
- Security & Secrets: Integrasikan Vault/secret manager; audit penggunaan `field_encryption`; jangan menulis secret ke log.
- Tests: Tambah unit/integration tests untuk `radius_service.create_user`, `update_user_password`, CoA audit flow, dan `dynamic_nas_api.adopt_nas_endpoint`.
- Deployment docs: Buat `docker-compose` / `helm` + runbook yang mencakup Go-engine, RabbitMQ, Redis (DB index usage), Zabbix, Alembic migrations, dan healthchecks.
- Observability: Tambah end-to-end tracing for CoA messages (request_id propagation) dan SLA alerts on failed CoA or RabbitMQ backlog.
- Simplify where possible: Jika Opex menjadi masalah, prioritasnya adalah otomatisasi runbook dan healthchecks; pertimbangkan menonaktifkan non-kritis (contoh: Zabbix) sementara.

6) Matriks Keputusan Singkat (kapan memilih apa)
- Jika butuh NOC-grade observability, CoA orchestration, dan analytics → pilih arsitektur CNIAP dan investasikan pada SRE & secret management.
- Jika butuh RADIUS cepat dan sederhana (tanpa telemetry) → gunakan FreeRADIUS + minimal UI (atau radiusdesk jika butuh billing).
- Jika lingkungan MikroTik-only dan solusi simple hotspot → MikroTik UM.
- Jika butuh SLA, policy engine, dan dukungan vendor → evaluasi solusi enterprise.

7) Lampiran: Checklist tindakan berikutnya
- [ ] Audit secret storage & rotasi
- [ ] Tambah tests untuk jalur radius kritikal
- [ ] Buat `docs/deploy/` berisi compose/helm + runbook
- [ ] Tambah observability tracing pada message-bus CoA
- [ ] Review performance & scaling plan untuk Go-engine & RabbitMQ

8) Arsitektur aktual di repo
- Frontend NAS dibangun sebagai operational console, bukan sekadar inventory screen. Lihat [frontend/src/app/radius/nas/page.tsx](frontend/src/app/radius/nas/page.tsx#L1) untuk orkestrasi state, fetch NAS, fetch trend, WebSocket real-time, bulk actions, dan modal operasional.
- Header operasional, filter panel, observability grid, table, detail modal, dan import modal masing-masing dipisahkan ke komponen tersendiri. Ini menunjukkan desain modular yang cukup matang untuk UI densitas tinggi.
- Komponen paling penting di frontend adalah [NasControlHeader](frontend/src/components/features/radius/nas/NasControlHeader.tsx#L1), [NasObservabilityGrid](frontend/src/components/features/radius/nas/NasObservabilityGrid.tsx#L1), [NasTable](frontend/src/components/features/radius/nas/NasTable.tsx#L1), [NasDetailModal](frontend/src/components/features/radius/nas/NasDetailModal.tsx#L1), [NasRegistrationModal](frontend/src/components/features/radius/nas/NasRegistrationModal.tsx#L1), dan [NasImportModal](frontend/src/components/features/radius/nas/NasImportModal.tsx#L1).
- Backend tidak hanya CRUD. Ia membagi domain menjadi: [radius_service](backend/app/domains/radius/services/radius_service.py#L1), [radius_coa_service](backend/app/domains/radius/services/radius_coa_service.py#L1), [nas_service](backend/app/domains/radius/services/nas_service.py#L1), [dynamic_nas_service](backend/app/domains/radius/services/dynamic_nas_service.py#L1), [coa_api](backend/app/api/v1/endpoints/coa_api.py#L1), [dynamic_nas_api](backend/app/api/v1/endpoints/dynamic_nas_api.py#L1), dan [portal](backend/app/api/public/portal.py#L1).
- Cross-engine messaging ditangani oleh [app/core/messaging.py](backend/app/core/messaging.py#L1) dan menyimpan request/response correlation id. Ini penting karena CoA dan disconnect bukan operasi local synchronous biasa.
- Secret handling sebagian didukung oleh [field_encryption](backend/app/security/encryption.py#L1) dan `SecretStr` di [config](backend/app/core/config.py#L1), tetapi model NAS masih menyimpan `secret` sebagai `String(128)` sementara beberapa field lain seperti SNMP `community` sudah memakai `EncryptedString`.

9) Alur data end-to-end
- NAS inventory flow: UI memanggil `/radius/nas`, backend membaca data NAS, telemetry overlay dari Zabbix/Redis, lalu UI menampilkan status, throughput, latency, dan availability.
- CoA bandwidth / VLAN / disconnect flow: UI atau endpoint API memvalidasi NAS context, membangun pesan CoA, mengirim ke RabbitMQ, Go engine mengeksekusi packet UDP, lalu hasilnya dipoll dari result backend.
- Portal flow: captive portal MikroTik mengirim login/logout/status request; backend memverifikasi password di `RadCheck`, mencatat `AuthEvent`, dan mengembalikan redirect atau status authorisasi MAC.
- Dynamic NAS adoption flow: endpoint auto-adopt memeriksa subnet policy, lalu menyimpan NAS baru dengan secret dan metadata audit minimal.
- Accounting flow: `radacct` dan turunannya tidak dibaca mentah secara langsung untuk dashboard utama; sistem memakai rollup analytics dan fallback query agar chart tetap terisi ketika job agregasi terlambat.

10) Bedah kemampuan per lapisan

10.1 Data plane dan skema FreeRADIUS
- CNIAP menang karena ia langsung berbicara dengan model FreeRADIUS: `RadCheck`, `RadReply`, `RadUserGroup`, `RadAcct`, `RadPostAuth`, dan metadata user. Itu membuat aplikasi mampu melakukan operasi atomic lintas tabel.
- Kelebihan pendekatan ini adalah kontrol penuh, bulk import, custom attributes, group priority, dan update password terpusat.
- Kekurangannya adalah coupling tinggi pada skema. Begitu struktur tabel atau kebiasaan atribut berubah, aplikasi harus ikut menyesuaikan.

10.2 Authentication dan portal
- FreeRADIUS murni unggul sebagai engine AAA, tetapi tidak menyediakan portal self-service, guest registration, atau check-onboarding seperti yang ada di `portal.py`.
- CNIAP menambahkan lapisan user lifecycle: login, logout, first-login check, guest registration, terms endpoint, dan MAC authorization status.
- Ini membuatnya lebih dekat ke produk kampus/ISP yang harus melayani banyak jenis pengguna, bukan sekadar autentikasi jaringan.

10.3 CoA, disconnect, dan policy enforcement
- CNIAP lebih maju daripada banyak UI RADIUS biasa karena CoA tidak hanya dipanggil, tetapi diorkestrasi sebagai pekerjaan terpisah dengan audit dan result waiting.
- `coa_api.py` memperlihatkan pola: resolve NAS, siapkan atribut, kirim ke Go, tunggu hasil, lalu kembalikan latency dan error yang bermakna.
- Dibanding daloRADIUS/radiusdesk, ini lebih cocok untuk operator yang butuh tindakan langsung ke sesi aktif.
- Dibanding FreeRADIUS murni, CNIAP menambahkan control-plane dan feedback loop.

10.4 Observability dan telemetry
- UI NAS di CNIAP sangat kuat pada observability: ada status online/offline, sessions, throughput, availability, degraded nodes, auth failure, filter by site/vendor/status, plus detail modal dengan analytics.
- `NasDetailModal` juga menggabungkan sesi accounting, interface registry, dan network analytics, yang berarti operator bisa berpindah dari inventory ke diagnosis tanpa keluar halaman.
- Dibanding daloRADIUS, ini jauh lebih NOC-like. daloRADIUS kuat di reporting dan billing, tetapi tidak sedalam telemetry live. FreeRADIUS murni bahkan tidak masuk area ini.

10.5 Security posture
- CNIAP sudah lebih dewasa dari kebanyakan proyek web RADIUS karena memakai `SecretStr`, enkripsi field, NT hash, rate limiting, dan allowed network checks.
- Namun, ada gap penting: secret encryption di aplikasi bukan substitusi bagi secret manager di infrastruktur, dan shared secret NAS masih perlu hardening karena belum semua field sensitif berada di jalur encrypted storage.
- Karena RabbitMQ, Redis, dan DB semua ada dalam jalur operasional, security hardening harus menganggap kebocoran satu komponen sebagai risiko lintas sistem.

11) Perbandingan mendalam per proyek

11.1 CNIAP
- Posisi: NOC/operations platform di atas FreeRADIUS.
- Menang di: workflow end-to-end, telemetry, CoA orchestration, portal, analytics, vendor-aware attribute mapping.
- Kalah di: kesederhanaan, jumlah komponen, biaya operasional, dan kebutuhan SRE.
- Cocok untuk: kampus besar, ISP menengah-besar, jaringan enterprise dengan tim operasi.

11.2 FreeRADIUS murni
- Posisi: mesin AAA inti.
- Menang di: kestabilan, modularitas, skala, umur proyek, penguasaan protokol.
- Kalah di: tidak ada UI, tidak ada telemetry, tidak ada workflow operasional, tidak ada portal bawaan.
- Cocok untuk: organisasi yang sudah punya tim infra sendiri dan hanya butuh server AAA.

11.3 daloRADIUS
- Posisi: web management klasik untuk FreeRADIUS.
- Menang di: kematangan fitur admin, accounting, billing, reporting, user/group/NAS management, operators, maintenance, graphs, dan GIS.
- Kalah di: pengalaman operasional real-time, arsitektur modern, dan NOC orchestration.
- Cocok untuk: deploy cepat yang butuh UI admin cukup lengkap tanpa harus membangun platform sendiri.
- Catatan sumber: repositori GitHub mereka mendeskripsikan user management, hotspot, NAS, groups, accounting, reporting, billing, graphs, configuration, maintenance, operators, GIS, dan voucher-like flows.

11.4 radiusdesk
- Posisi: RADIUS management + network management terutama OpenWrt/mesh/appliance-centric.
- Menang di: orientasi perangkat jaringan, mesh/OpenWrt management, hardware reuse, serta positioning sebagai solusi jaringan skala lapangan.
- Kalah di: kedalaman observability dan orkestrasi operasi yang terpisah seperti di CNIAP.
- Cocok untuk: penyedia jaringan yang sangat peduli pengelolaan AP/OpenWrt dan mesh.
- Catatan sumber: situs radiusdesk menyebutnya sebagai RADIUS server berbasis FreeRADIUS, dengan MESHdesk untuk mesh network dan APdesk untuk OpenWrt, serta dukungan hardware luas.

11.5 MikroTik User Manager
- Posisi: AAA terpadu di dalam RouterOS.
- Menang di: integrasi native dengan RouterOS, web interface user, batch creation, voucher, payments, TOTP, profiles, limitations, custom attributes, sessions, dan router-level CoA/port settings.
- Kalah di: keterikatan pada license level RouterOS, database lokal pada perangkat, dan vendor lock-in.
- Cocok untuk: ekosistem MikroTik-only atau hotspot yang ingin manajemen langsung di router.
- Catatan sumber: dokumentasi MikroTik menjelaskan pusat database user, profile, payment, sessions, routers, web interface, batch creation, TOTP, voucher export, report generation, dan RADIUS attributes.

11.6 Enterprise NAC/AAA
- Posisi: platform compliance/policy/identity skala besar.
- Menang di: HA, policy engine, compliance, integrasi IdP/AD, audit, dukungan vendor, dan seringkali lifecycle management yang lebih lengkap.
- Kalah di: biaya, kompleksitas lisensi, dan fleksibilitas kustomisasi terbatas dibanding membangun sendiri.
- Cocok untuk: organisasi yang mengejar SLA, audit formal, dan tidak ingin memelihara arsitektur multi-service sendiri.

12) Matriks tradeoff yang sebenarnya

| Dimensi | CNIAP | FreeRADIUS | daloRADIUS | radiusdesk | MikroTik UM | Enterprise |
|---|---|---|---|---|---|---|
| Time-to-value | Sedang | Cepat kalau hanya server | Cepat | Sedang | Sangat cepat jika MikroTik-only | Cepat bila budget ada |
| Operational depth | Sangat tinggi | Rendah | Sedang | Sedang | Sedang | Sangat tinggi |
| Architecture complexity | Tinggi | Rendah | Sedang | Sedang | Rendah | Tinggi |
| Multi-vendor | Tinggi | Tinggi | Tinggi | Sedang-Tinggi | Rendah | Tinggi |
| Live observability | Tinggi | Rendah | Rendah-Sedang | Sedang | Rendah | Tinggi |
| CoA orchestration | Tinggi | Tinggi secara protokol, rendah pada UX | Sedang | Sedang | Sedang | Tinggi |
| Vendor lock-in | Rendah-Sedang | Rendah | Rendah | Rendah-Sedang | Tinggi | Tinggi |
| Opex burden | Tinggi | Rendah | Sedang | Sedang | Rendah | Sedang-Tinggi |

13) Apa yang paling kuat dari CNIAP
- Ia bukan hanya panel admin. Ia menggabungkan inventory, monitoring, accounting, portal, and policy actions dalam satu working surface.
- Ia mengurangi jarak antara mendeteksi masalah dan melakukan tindakan: lihat NAS, lihat sesinya, lihat trend, lalu kirim CoA atau disconnect.
- Ia mengarah ke pola "operator console" yang lebih mirip NOC tool daripada web admin klasik.
- Ia juga menunjukkan pemisahan tanggung jawab yang sehat: UI tidak mengerjakan packet delivery, backend tidak mengolah semua telemetry langsung, dan hasil operasi dibawa kembali ke UI lewat messaging/result backend.

14) Apa yang paling lemah dari CNIAP
- Kompleksitas deploy dan debugging lintas komponen.
- Karena ada lebih banyak moving parts, kegagalan kecil bisa terlihat sebagai gangguan besar pada UX.
- Kode sudah menunjukkan banyak hardening, tetapi hardening bukan pengganti pengujian dan runbook.
- Beberapa fitur terlihat belum menjadi satu pengalaman terpadu penuh, misalnya ada komponen observability tambahan yang belum tentu semua dipasang dalam halaman utama.
- Ada risiko “platform sprawl”: banyak modul bagus, tetapi bila tidak diikat ke story operasional yang jelas, pengguna bisa merasa fiturnya banyak tetapi alurnya kurang sederhana.

15) Penilaian kematangan
- Data model dan CRUD RADIUS: 5/5.
- CoA / disconnect orchestration: 4/5.
- Real-time observability UI: 4/5.
- Security hardening: 3/5.
- Test coverage jalur kritikal: 3/5.
- Deployment/operational readiness: 3/5.
- Product coherence: 4/5.
- Overall: sekitar 3.8/5.

Interpretasi:
- Jika targetnya adalah "membuat satu panel operasi RADIUS modern yang jauh lebih kuat daripada web admin tradisional", maka proyek ini berhasil.
- Jika targetnya adalah "pengganti FreeRADIUS yang sederhana dan ringan", maka proyek ini terlalu berat.
- Jika targetnya adalah "solusi enterprise NAC out-of-the-box", maka proyek ini mendekati operasi enterprise, tetapi masih perlu hardening dan process maturity.

16) Verdict yang paling jujur
- Ya, kita berhasil mencapai tujuan fungsional utama.
- Tidak, kita belum selesai pada level operasi produksi penuh yang benar-benar hardened.
- Secara strategis, proyek ini berada di tengah: lebih kuat daripada daloRADIUS/radiusdesk dalam observability dan control-plane, jauh lebih lengkap daripada FreeRADIUS murni, tetapi jauh lebih rumit untuk dioperasikan.
- Itu bukan kegagalan desain; itu konsekuensi logis dari tujuan yang memang ingin lebih dari sekadar UI RADIUS.

17) Rekomendasi keputusan
- Pertahankan arsitektur ini bila tujuan akhirnya adalah NOC-grade RADIUS operations platform.
- Sederhanakan dan dokumentasikan bila tim operasi kecil.
- Jangan mencoba menjadikannya sekadar pengganti FreeRADIUS UI biasa; itu akan membuat kompleksitasnya tampak berlebihan.
- Fokus perbaikan berikutnya seharusnya bukan fitur baru, tetapi stabilisasi: secret handling, E2E tracing, runbook, alerting, dan test coverage.

---
Dokumen ini dibuat untuk membantu tim memutuskan langkah lanjutan: apakah melanjutkan investasi di arsitektur saat ini atau memprioritaskan pengurangan kompleksitas/berpindah ke solusi lain.

File terkait: lihat API/implementasi di [backend/app/domains/radius/services/radius_service.py](backend/app/domains/radius/services/radius_service.py#L1-L20), [backend/app/domains/radius/services/radius_coa_service.py](backend/app/domains/radius/services/radius_coa_service.py#L1-L20), dan UI di [frontend/src/app/radius/nas/page.tsx](frontend/src/app/radius/nas/page.tsx#L1-L40).
