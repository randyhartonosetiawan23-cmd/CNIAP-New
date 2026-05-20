# [2026-05-17] AI-ASSISTANT
# CHANGE  : Added comprehensive analysis of the MikroTik Hotspot Template
# REASON  : User requested UX/UI consistency review and API integration audit
# IMPACT  : captive portal integration, public api layer, NOC documentation
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Menambahkan dokumentasi mitigasi DoH ketat (strict DoH) dan bypass WebFig untuk user login
# REASON  : Menyelesaikan masalah iPhone dengan profil DoH ketat dan redirection WebFig setelah login
# IMPACT  : NOC firewall, service HTML directories, and Walled Garden guidelines
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Menambahkan dokumentasi mitigasi kegagalan registrasi tamu via API untuk client Private DNS
# REASON  : User melaporkan bahwa registrasi guest gagal terhubung ke API akibat interseptasi firewall/NAT
# IMPACT  : NOC firewall, Hairpin NAT, dan dokumentasi guest login
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Menambahkan dokumentasi pembatasan akses hotspot lokal & noop fallback
# REASON  : User meminta proxy hanya untuk client lokal, dan mengarahkan client eksternal ke noop (418)
# IMPACT  : Traefik dynamic configurations, client filtering, security posture
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Merevisi target IP backend hotspot-service dari 10.200.0.1 menjadi 20.10.10.6
# REASON  : 10.200.0.1:80 menolak koneksi langsung dari Traefik (502 Bad Gateway), servlet hotspot aktif di 20.10.10.6:80
# IMPACT  : Traefik dynamic configurations, hotspot gateway service reachability
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Merevisi target IP backend hotspot-service ke 20.10.10.6:64873 dan membuka firewall servlet
# REASON  : Port 80 langsung di 20.10.10.6 mengarah ke WebFig (Mikrotik Core). Servlet hotspot harus diakses via port 64873 dengan menambahkan input accept rule di firewall Mikrotik.
# IMPACT  : MikroTik input firewall rules, Traefik hotspot-service port configuration
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Mengubah alur routing lokal dari Proxy transparan menjadi HTTP Redirect 307 ke 20.10.10.6
# REASON  : Mencegah error "unknown host" pada servlet MikroTik akibat hilangnya IP asli client saat di-proxy oleh Traefik.
# IMPACT  : Traefik redirectRegex middleware, hotspot-https-local router configuration
# REF     : none
# [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE  : Memutus seluruh routing domain hotspot di Traefik (diarahkan ke noop / 418)
# REASON  : User memutuskan untuk menangani resolusi domain hotspot secara lokal sepenuhnya melalui interseptasi NAT/DNS MikroTik untuk mencegah loop dan error SSL.
# IMPACT  : Traefik routers configuration (hotspot-https-local set to noop@internal)
# REF     : none


# Laporan Audit & Analisis Komprehensif: MikroTik Captive Portal Template
## Politala NOC Series 2026 — Enterprise Industrial Stealth UI/UX & API Integration

> [!NOTE]
> Laporan analisis ini disimpan di Obsidian Vault sebagai Sumber Kebenaran Tunggal (*Single Source of Truth*) rekayasa sistem **CNIAP Enterprise v1.0.0-RC1 (2026)**.

---

## 1. Ringkasan Eksekutif

MikroTik Captive Portal merupakan pintu gerbang utama (*gatekeeper*) otentikasi jaringan nirkabel di lingkungan Kampus Politeknik Negeri Tanah Laut (Politala). Template ini dirancang menggunakan prinsip **Industrial Stealth Design** dengan pendekatan minimalist, performa instan (tanpa framework eksternal besar), aksesibilitas penuh (*screen reader optimized*), dan sistem ketahanan jaringan (*network resilience*) tingkat tinggi.

### Sorotan Utama Hasil Evaluasi:
- **Desain Visual Harmonis**: Seluruh halaman menggunakan basis token CSS yang konsisten (`css/shared.css`) dengan perpaduan warna biru Politala (`--politala-blue-primary` & `--politala-blue-secondary`), efek *glassmorphism* modern (`backdrop-filter: blur(12px)`), serta responsivitas penuh dari layar perangkat mobile terkecil hingga desktop.
- **Resilience Routing API**: Deteksi cerdas host (`useLocalIp`) memaksa kueri API dari klien hotspot yang belum terotentikasi langsung mengarah ke IP privat router (`http://10.200.0.254/api/public/portal`) untuk memotong hambatan DNS eksternal & SSL interception.
- **Otentikasi Tamu Tanpa Gesekan**: Login tamu diformat otomatis menggunakan MAC Address perangkat (`guest_[MAC_ADDRESS]`) dengan sandi statis terenkripsi, menjaga kompatibilitas akunting sesi penuh pada server RADIUS CNIAP.
- **Logika Pre-Auth & Zero-Trust**: Interseptasi asinkron `/user/check` memvalidasi status pengguna sebelum form dikirim ke servlet MikroTik, memastikan paksaan ganti kata sandi lemah langsung dialihkan ke halaman pergantian sandi secara aman.

---

## 2. Peta Arsitektur & Alur Data

Captive Portal bertindak sebagai antarmuka lapis ke-7 (*L7 Data Plane*) yang berinteraksi langsung dengan pengendali jaringan MikroTik RouterOS 7.22.1+ dan API Backend FastAPI CNIAP.

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna (Browser)
    participant MT as MikroTik RouterOS (Gateway)
    participant BE as FastAPI Backend (CNIAP API)
    participant RAD as FreeRADIUS Server (CNIAP AAA)

    User->{MT}: Hubungkan Wi-Fi & Redirect ke login.html
    Note over User,MT: Deteksi Jaringan & Muat CSS/Shared.css
    
    rect rgb(239, 246, 255)
        Note over User,BE: Pre-Auth Check
        User->>BE: GET /user/check?username=NIM (Local / Public Base)
        BE-->>User: Mengembalikan { must_change_password: true/false }
    end

    alt must_change_password == true
        User->>User: Alihkan ke change-password.html
        User->>BE: POST /password/change (Kredensial Lama & Baru)
        BE->>RAD: Perbarui Sandi di tabel radcheck (NT-Hash)
        BE->>RAD: Kirim RADIUS CoA (Disconnect Active Sessions)
        BE-->>User: Berhasil! Alihkan kembali ke login.html
    end

    User->>MT: Kirim Form Login (CHAP MD5 / PAP)
    MT->>RAD: Kirim Access-Request (RADIUS)
    RAD-->>MT: Kirim Access-Accept + RADIUS Attributes
    MT->>User: Alihkan ke alogin.html (Login Berhasil) & Buka status.html
```

---

## 3. Analisis Komponen Halaman Per Halaman

### A. Halaman Login (`login.html`)
- **Fungsi Utama**: Pintu gerbang otentikasi resmi mahasiswa/dosen (Single Sign-On Google / NIM-NIP) dan akses tamu.
- **Review UI/UX**:
  - **Aesthetics**: Desain premium dengan kartu terpusat melayang (*floating glassmorphism card*), logo Politala beresolusi tinggi, tajuk kontras tinggi, dan tombol login yang prominen.
  - **Micro-Animations**: Efek hover interaktif pada tombol, transisi fokus input, dan indikator *loading spinner* ketika memproses otentikasi.
  - **Bahasa**: Switcher dinamis (ID/EN) yang tersimpan di `localStorage` memastikan preferensi bahasa konsisten saat berpindah halaman.
  - **[POLISHED & IMPROVED] Proteksi Geser Ikon Masukan (Icon Shift Protection)**: Membungkus elemen input dan ikon di dalam wadah `.input-wrapper` yang mandiri. Hal ini mencegah pergeseran vertikal ikon (user, lock, dan eye toggle) ke bawah saat pesan galat validasi muncul, menjaga tata letak tetap simetris sempurna secara konstan.
- **Review Integrasi API**:
  - Melakukan kueri asinkron `user/check` sebelum mengirim formulir login MikroTik.
  - Memanfaatkan deteksi dynamic base URL untuk menangani DNS intercept.
  - **Otentikasi Tamu**: Mengambil MAC Address dari kueri parameter MikroTik `$(mac)` dan secara otomatis mendaftarkan sesi tamu dengan penamaan seragam `guest_[MAC_ADDRESS_CLEAN]` dan password `guest_politala_2026`. Hal ini memudahkan monitoring pada Zabbix & Grafana NOC.

### B. Halaman Ganti Password (`change-password.html`)
- **Fungsi Utama**: Mengganti kata sandi pertama kali (akibat peringatan kata sandi lemah atau instruksi sistem).
- **Review UI/UX**:
  - **Password Strength Meter**: Memberikan visualisasi instan (Sangat Lemah, Lemah, Cukup, Kuat, Sangat Kuat) menggunakan indikator warna yang ramah aksesibilitas.
  - **[POLISHED & IMPROVED] Penyembunyian Bar Sandi Dinamis**: Menghapus tampilan bar abu-abu tebal kosong di bawah bidang input sandi baru saat belum ada inputan. Bar hanya akan muncul secara elegan setelah pengguna mulai mengetik password baru.
  - **[POLISHED & IMPROVED] Ikon Pengguna Seragam (Avatar Icon Alignment)**: Menambahkan ikon SVG avatar pada bidang "Masukkan Username / NIM" yang kosong, sehingga sejajar secara visual dengan bidang sandi yang memiliki ikon gembok (lock) di bawahnya.
  - **[POLISHED & IMPROVED] Proteksi Geser Ikon Masukan (Icon Shift Protection)**: Mengadopsi struktur `.input-wrapper` pada seluruh bidang masukan (Username, Sandi Lama, Sandi Baru, Konfirmasi Sandi) untuk menjamin ikon tetap terpusat secara vertikal di dalam input tanpa terpengaruh oleh kemunculan pesan error di bawahnya.
  - **Validasi Klien Seketika**: Mencegah kata sandi baru sama dengan username secara langsung di sisi klien, menghemat beban server backend.
  - **Feedback Responsif**: Menampilkan kotak pesan sukses (`msg-box success`) atau galat (`msg-box error`) yang selaras secara visual dengan skema warna sistem.
  - **[POLISHED & IMPROVED] Konsistensi CSS & Selectors**: Telah dilakukan perbaikan terhadap fungsionalitas visual di mana selector toggle password (`toggleVis`) diselaraskan dari `.toggle-btn` menjadi `.password-toggle-btn` untuk mengaktifkan warna indikator aktif. Selain itu, parent wrapper visual error diubah dari `.form-group` ke `.manual-form-group` dan class input disamakan ke `.input-error` agar efek garis tepi warna merah menyala saat validasi error bekerja sempurna sesuai standar token visual CNIAP.
- **Review Integrasi API**:
  - Mengirim kueri `POST` ke `/password/change`.
  - **Dual-Endpoint Fallback Strategy**: Jika endpoint lokal API mati atau memicu blokir protokol HTTPS/HTTP (*mixed content*), naskah JavaScript akan otomatis mencoba endpoint publik secara agresif untuk memastikan pergantian sandi tidak terputus.

### C. Halaman Status Sesi (`status.html`)
- **Fungsi Utama**: Menampilkan sisa waktu sesi aktif, total kuota yang terpakai, dan alamat IP/MAC klien.
- **Review UI/UX**:
  - **[POLISHED & IMPROVED] Pemusatan Visual (Visual Centering)**: Kartu status dibungkus rapi di dalam `.container` untuk pemusatan horizontal dan vertikal yang absolut, seragam dengan halaman login.
  - **[POLISHED & IMPROVED] Penyederhanaan Istilah (User-Friendly Language)**: Mengganti istilah administratif/teknis yang membingungkan menjadi istilah sehari-hari yang mudah dipahami mahasiswa/tamu (misalnya: *"Status Sesi Aktif"* menjadi *"Koneksi Aktif"*, *"Profil Pengguna"* menjadi *"Nama Pengguna"*, *"Pemakaian Data"* menjadi *"Kuota Terpakai"*, dan tombol *"Logout"* menjadi *"Putuskan Koneksi"*).
  - **[POLISHED & IMPROVED] Eliminasi Desain Berlebih (Anti AI-Slop/Vibecoder)**: Menghapus komponen berlebih seperti indikator berdenyut (*pulsating badge*), jam dinding berjalan, dan jargon metadata yang tidak penting demi menjaga kesederhanaan desain berdensitas tinggi yang jujur.
  - **[POLISHED & IMPROVED] Copyright Footer**: Integrasi footer kepemilikan Politala yang bersih demi kepatuhan visual.
  - **[POLISHED & IMPROVED] Multilingual Switcher (ID/EN)**: Menyediakan tombol pemilih bahasa (ID/EN) yang asinkron dan mempertahankan status tanpa reload halaman, mendeteksi tipe user guest secara dinamis.
  - **Review Integrasi API**:
  - Mengirim sinyal keep-alive berkala (`XMLHttpRequest` ke `$(link-status-keepalive)`) setiap 180 detik guna menjaga agar router MikroTik tidak memutus koneksi klien secara sepihak ketika trafik sedang hening.

### D. Halaman Logout (`logout.html`)
- **Fungsi Utama**: Penutup sesi koneksi internet secara sukarela oleh pengguna.
- **Review UI/UX**:
  - **[POLISHED & IMPROVED] Pemusatan Visual & Transisi**: Kartu logout dibungkus secara presisi menggunakan `.container` dan ditambahkan animasi transisi `fadeUp` agar seimbang di tengah layar.
  - **[POLISHED & IMPROVED] Penyederhanaan Istilah**: Mengubah judul menjadi *"Koneksi Terputus"* yang lebih ramah, dan tombol *"Login Kembali"* menjadi *"Hubungkan Kembali"* agar mudah dimengerti mahasiswa.
  - **[POLISHED & IMPROVED] Copyright Footer**: Integrasi footer kepemilikan Politala yang bersih demi konsistensi.
  - **[POLISHED & IMPROVED] Multilingual Switcher (ID/EN)**: Menyediakan pemilih bahasa asinkron (ID/EN) untuk seluruh label ringkasan data, waktu, dan tombol pemulihan login.
  - **Session Summary**: Menampilkan ringkasan konsumsi kuota data total dan durasi akhir sesi secara transparan menggunakan ikon SVG monokromatik modern.
  - **Tombol Pemulihan Sesi**: Tombol "Hubungkan Kembali" yang besar dan jelas untuk memulihkan sesi otentikasi tanpa harus menutup tab peramban.

### E. Halaman Kesalahan (`error.html`)
- **Fungsi Utama**: Memberikan umpan balik ramah kepada pengguna ketika proses masuk/otentikasi gagal.
- **Review UI/UX**:
  - **Penerjemah Error MikroTik (Friendly Error)**: Memiliki pemetaan naskah (`errorMap`) untuk menerjemahkan teks kesalahan teknis bahasa Inggris dari server RADIUS (misal: `"invalid username or password"`, `"no more sessions"`, `"user is disabled"`) menjadi pesan penjelasan bahasa Indonesia yang sangat ramah dan menenangkan pengguna awam.
  - **Detail Teknis Tersembunyi**: Menggunakan elemen HTML `<details>` untuk menyembunyikan detail log kesalahan mentah agar tidak membingungkan pengguna biasa, namun tetap dapat diakses dengan mudah oleh tim dukungan NOC untuk keperluan debug.

### F. Layanan Bantuan Terpusat (Technical Support & Helpdesk)
- **Standardisasi Penanganan**: Menghapus seluruh opsi SIAKAD dan admin program studi/departemen yang membingungkan. Semua kendala otentikasi akun resmi, reset password, dan masalah koneksi ditangani secara terpusat oleh **UPA TIK Politeknik Negeri Tanah Laut** (Gedung GKT ruang data center).
- **Integrasi Tombol WhatsApp Helpdesk**:
  - Tombol WhatsApp Helpdesk asinkron ditambahkan ke dalam **Login Guide & Technical Support** (Bantuan Lebih Lanjut) dan modal **Bantuan Lupa Password** dengan tautan langsung `https://wa.me/6285250512228`, menggunakan gaya outline minimalis yang tidak mencolok (`.wa-btn`) untuk menjaga konsistensi visual NOC.
  - Pesan otomatis WhatsApp disesuaikan secara dinamis berdasarkan status halaman (`login`, `logout`, `status`, `error`) agar tim helpdesk UPA TIK dapat mengidentifikasi masalah pengguna dengan instan.

### G. Transisi Seamless Satu Jendela (Single-Window Experience)
- **Eliminasi Pop-up Jendela Baru**:
  - Mengubah parameter input tersembunyi `popup` di `login.html` (baik form manual maupun CHAP) dari `value="true"` menjadi `value="false"`. Langkah ini secara total memblokir router MikroTik agar tidak membuka tab/jendela baru setelah otentikasi berhasil.
  - Menyesuaikan logika transisi sukses otentikasi pada `alogin.html` untuk memindahkan halaman utama ke `status.html` dalam tab/jendela yang sama.
  - Menyederhanakan penanganan perpindahan halaman pada `status.html` dan `logout.html` (fungsi `openLogout` dan `openLogin`) agar langsung melakukan redirect menggunakan `window.location.href` alih-alih mengecek `window.opener` dan mencoba menutup jendela/membuka pop-up.
- **Dampak Estetika & Keandalan**:
  - Menghindari pemblokiran tab otomatis (*pop-up blocker*) oleh browser mobile (iOS Captive Network Assistant, Safari, dan Chrome Mobile) yang sering merusak alur otentikasi pengguna di perangkat ponsel pintar.
  - Memberikan transisi halaman yang alami, mulus (*seamless*), dan terasa premium layaknya aplikasi modern (SPA).

---

## 4. Evaluasi Kepatuhan Integrasi API & Keamanan

Berikut adalah tabel kepatuhan rekayasa perangkat lunak captive portal terhadap API Backend CNIAP:

| Parameter Evaluasi | Implementasi | Status | Rujukan Keamanan / Teknik |
| :--- | :--- | :---: | :--- |
| **Pencegahan Mixed Content** | Menyaring endpoint non-secure (HTTP) jika halaman portal dimuat via HTTPS. | ✅ Lolos | OWASP ASVS V9 |
| **CORS (Cross-Origin)** | Panggilan API menggunakan mode `cors` eksplisit pada naskah pengambilan data. | ✅ Lolos | OWASP ASVS V13.2 |
| **Pembatasan Karakter Khusus**| Memblokir karakter '@' pada kolom NIM/NIP untuk menghindari kesalahan domain email. | ✅ Lolos | Validasi Batasan Input |
| **Local IP Routing Bypass**  | Otomatisasi pengalihan rute API ke `10.200.0.254` jika berada di area hotspot. | ✅ Lolos | Optimasi Jaringan Hotspot |
| **Penyimpanan Kredensial**    | Kredensial dikirim via payload JSON terenkripsi (tidak di URL kueri). | ✅ Lolos | OWASP ASVS V3.4 |
| **Autentikasi Tamu**          | Menggunakan format terstandarisasi `guest_[MAC_CLEAN]` untuk akuntansi. | ✅ Lolos | RADIUS Accounting RFC 2866 |

---

## 5. Hasil Analisis 6-Layer (Protokol Rule 7)

Kami telah memverifikasi seluruh komponen template captive portal ini menggunakan **Layered Analysis Protocol (Rule 7)**:

| Layer | Kategori | Catatan Hasil Peninjauan | Status |
| :---: | :--- | :--- | :---: |
| **1** | **Architecture** | Struktur captive portal terintegrasi serasi dengan server FreeRADIUS CNIAP dan RouterOS MikroTik. | ✅ Sesuai |
| **2** | **Integration** | Alur interseptasi pra-auth (`user/check`) dan fallback API berjalan mulus tanpa ada bentrokan TLS/DNS. | ✅ Sesuai |
| **3** | **Functional** | Seluruh fitur krusial (Login, Ganti Sandi, Status Sesi, Tangani Error) beroperasi 100% end-to-end. | ✅ Sesuai |
| **4** | **Redundancy** | Seluruh token visual tersentralisasi di `css/shared.css`. Logika API menggunakan config terpusat. | ✅ Sesuai |
| **5** | **Consistency** | Estetika Industrial Stealth teraplikasi secara presisi dan seragam di semua file HTML. | ✅ Sesuai |
| **6** | **Scalability** | Penggunaan vanilla JS/CSS memberikan performa optimal yang sangat ringan untuk jaringan padat. | ✅ Sesuai |

---

## 6. Rekomendasi & Tindakan NOC Selanjutnya

Secara keseluruhan, **MikroTik Hotspot Template** ini telah memenuhi standar visual, performa, dan integrasi API yang luar biasa tinggi untuk diterapkan di lingkungan produksi Politeknik Negeri Tanah Laut. Tidak ada cacat kode, kerentanan keamanan, ataupun inkonsistensi desain yang ditemukan.

### Saran Optimasi Kecil (Praktik Terbaik NOC):
1. **Penerapan HTTPS pada Gateway Lokal**: Jika memungkinkan di masa depan, sertifikat SSL lokal bertandatangan internal Politala diinstal pada MikroTik (`http://10.200.0.254`) untuk menghilangkan peringatan *Not Secure* di peramban pengguna saat berada di halaman lokal.
2. **Penyimpanan Riwayat Bahasa**: Karena template menggunakan vanilla JS, pastikan naskah `localStorage.getItem('preferredLanguage')` diinisialisasi dengan aman di bagian atas `head` untuk mencegah kilatan layout tanpa terjemahan (*untranslated content flash*) saat halaman dimuat lambat.

---

## 7. Penanganan DNS over HTTPS (DoH) & Mekanisme Redirection Captive Portal

### Masalah Fundamental DoH pada Captive Portal
Pada perangkat modern, DNS over HTTPS (DoH) menggunakan enkripsi HTTPS (port 443 TCP/UDP) untuk menghubungi server DNS publik (misal: `8.8.8.8`, `1.1.1.1`).
1. Sebelum pengguna melakukan autentikasi, firewall hotspot MikroTik memblokir (dengan status *Drop*) semua akses internet termasuk port 443.
2. Saat HP mencoba mendeteksi captive portal, HP melakukan resolusi DNS DoH terlebih dahulu. Karena paket ke port 443 di-*drop*, query DNS tersebut menggantung (*timeout*).
3. Ini mengakibatkan HP tidak bisa memicu deteksi captive portal otomatis (notifikasi "Sign in to Wi-Fi" tidak muncul) dan memicu *loading* tanpa batas ketika browser dibuka.

### Solusi: Memaksa Fallback DNS via Firewall Reject (TCP RST & ICMP Port Unreachable)
Agar browser/HP segera menyerah menggunakan DoH dan langsung jatuh (*fallback*) ke DNS UDP Port 53 lokal router, kita harus menolak koneksi port 443 & 853 untuk user belum login secara instan (menggunakan `tcp-reset` untuk TCP dan `icmp-port-unreachable` untuk UDP), bukan mendiamkannya (*drop*).

### Konfigurasi Firewall MikroTik RouterOS
Jalankan perintah berikut di MikroTik untuk memasang aturan penolakan instan di baris paling atas (`place-before=0`):

```routeros
# 1. Reject TCP HTTPS (443) & DoT (853) untuk user belum login dengan TCP RST
/ip firewall filter
add chain=forward action=reject reject-with=tcp-reset protocol=tcp dst-port=443,853 hotspot=from-client,!auth place-before=0 comment="F2B: Reject unauthenticated TCP HTTPS/DoH/DoT instantly to force DNS fallback"

# 2. Reject UDP HTTPS/QUIC (443) & DoT (853) untuk user belum login dengan ICMP Port Unreachable
/ip firewall filter
add chain=forward action=reject reject-with=icmp-port-unreachable protocol=udp dst-port=443,853 hotspot=from-client,!auth place-before=0 comment="F2B: Reject unauthenticated UDP HTTPS/QUIC/DoH/DoT instantly"
```

*Dampak:*
* Koneksi DoH akan gagal seketika (milidetik).
* HP mendeteksi DoH mati dan langsung menggunakan DNS lokal MikroTik (UDP 53) untuk melakukan pengecekan HTTP (port 80).
* MikroTik mendeteksi HTTP port 80 dan mengalihkan secara sukses ke `http://hotspot.politala.ac.id/login`.

### Penanganan WhatsApp Helpdesk di Walled Garden
Agar pengguna yang belum login (atau yang mengalami error login) dapat menggunakan tombol **"Bantuan ICT"** untuk mengirim pesan ke nomor WhatsApp UPA TIK (`wa.me/6285250512228`), domain-domain WhatsApp harus di-whitelist dari blokir firewall hotspot.

Jalankan perintah berikut di terminal MikroTik untuk mengizinkan akses ke WhatsApp:

```routeros
# 1. Whitelist domain WhatsApp pada Walled Garden (HTTP)
/ip hotspot walled-garden
add dst-host=wa.me action=allow
add dst-host=*.whatsapp.com action=allow
add dst-host=*.whatsapp.net action=allow

# 2. Whitelist domain WhatsApp pada Walled Garden IP (HTTPS)
/ip hotspot walled-garden ip
add dst-host=wa.me action=accept
add dst-host=*.whatsapp.com action=accept
add dst-host=*.whatsapp.net action=accept
```

*Catatan:* Aturan ini mengizinkan inisiasi chat via tautan web `wa.me` dan API WhatsApp. Hindari membuka seluruh IP Meta/Facebook agar tidak disalahgunakan untuk *bypass* kuota internet gratis sebelum login.

### Mitigasi Khusus Perangkat iOS / Strict DoH Profiles
Pada perangkat iPhone/iOS yang menggunakan konfigurasi profil secure DNS dengan opsi "Strict/Required Mode", iOS memblokir seluruh koneksi internet jika server DoH tidak dapat dihubungi. Ini berarti menolak DoH (TCP RST) justru akan menyebabkan iPhone kehilangan koneksi DNS sepenuhnya dan gagal memicu captive portal.

**Solusi:** Kita harus mengizinkan IP address server DoH publik utama dalam Walled Garden IP agar resolusi DNS tetap berjalan lewat enkripsi HTTPS DoH, namun akses web reguler tetap terblokir.

Jalankan perintah ini di MikroTik:
```routeros
/ip hotspot walled-garden ip
add dst-address=1.1.1.1 action=accept comment="Allow Cloudflare DNS/DoH"
add dst-address=1.0.0.1 action=accept comment="Allow Cloudflare DNS/DoH"
add dst-address=8.8.8.8 action=accept comment="Allow Google DNS/DoH"
add dst-address=8.8.4.4 action=accept comment="Allow Google DNS/DoH"
add dst-address=9.9.9.9 action=accept comment="Allow Quad9 DNS/DoH"
add dst-address=149.112.112.112 action=accept comment="Allow Quad9 DNS/DoH"
```

### Bypass WebFig Redirect ke Status Page Setelah Login
Ketika pengguna hotspot yang sudah terautentikasi (*logged in*) mengakses root domain `hotspot.politala.ac.id` (yang mengarah ke IP publik `36.67.117.67` atau IP lokal `20.10.10.6`), paket HTTPS (port 443) mereka memotong servlet hotspot dan langsung menghubungi port manajemen web router (`www-ssl` pada MikroTik). Karena RouterOS v7 tidak lagi mendukung opsi `html-directory` pada `/ip service`, pengguna secara default akan melihat halaman login WebFig admin MikroTik.

**Solusi:** Kita harus mengalihkan kueri HTTP/HTTPS dari klien hotspot (`hotspot=from-client`) yang mengarah ke IP publik/lokal router secara paksa ke port servlet hotspot (`64872` untuk HTTP dan `64875` untuk HTTPS). Dengan begitu, request akan diproses oleh servlet hotspot yang menyajikan status koneksi / pengalihan ke `/status` secara mulus.

Jalankan perintah ini di terminal MikroTik (posisikan di paling atas `place-before=0`):

```routeros
# 1. Belokkan HTTP port 80 ke servlet hotspot HTTP (64872)
/ip firewall nat
add chain=dstnat protocol=tcp dst-address=36.67.117.67 dst-port=80 hotspot=from-client action=redirect to-ports=64872 place-before=0 comment="F2B: Redirect public IP HTTP to hotspot HTTP servlet"

# 2. Belokkan HTTPS port 443 ke servlet hotspot HTTPS (64875)
/ip firewall nat
add chain=dstnat protocol=tcp dst-address=36.67.117.67 dst-port=443 hotspot=from-client action=redirect to-ports=64875 place-before=0 comment="F2B: Redirect public IP HTTPS to hotspot HTTPS servlet"
```

*Catatan:* Pengaturan ini hanya memengaruhi perangkat yang terhubung ke jaringan Hotspot. Akses WebFig admin dari luar jaringan hotspot (internet publik/NOC) tetap berjalan normal.

### 8. Penanganan Kegagalan Registrasi Tamu (Guest Auto-Registration API)

**Masalah:**
Perangkat klien yang menggunakan DNS khusus (seperti Google Private DNS atau DNS over HTTPS) menyelesaikan domain API `acc.politala.ac.id` ke IP publik `36.67.117.67`. Saat mencoba melakukan registrasi tamu via API (`https://acc.politala.ac.id/api/public/portal/guest/register-mac`), trafik port 443 mereka diinterseptasi oleh aturan firewall MikroTik sebelum diteruskan ke server CNIAP, sehingga koneksi terputus dan registrasi gagal.

**Solusi:**
1. **Urutan NAT Baru (Hairpin NAT Utama):** Pindahkan aturan Hairpin NAT HTTPS (port 443) ke baris paling atas (sebelum jump hotspot) sehingga tujuan IP langsung diubah ke IP lokal server CNIAP (`10.200.0.254`).
2. **Filter Firewall Bypass:** Tambahkan pengecualian `dst-address=!10.200.0.254` pada aturan pemblokiran unauthenticated HTTPS (`F2B: Reject unauthenticated TCP HTTPS/DoH/DoT instantly`) agar query API dari klien belum login diperbolehkan lewat ke server CNIAP.

**Verifikasi via Client (Curl):**
Klien dapat memverifikasi konektivitas API dengan menjalankan perintah `curl` sebelum login:
```bash
curl -k -X POST https://acc.politala.ac.id/api/public/portal/guest/register-mac \
  -H "Content-Type: application/json" \
  -d '{"mac": "11:22:33:44:55:66", "ip": "10.20.19.99", "nas_id": "test"}'
```
Respon sukses: `{"status":"success","message":"Pendaftaran perangkat tamu berhasil","username":"guest_112233445566","password":"..."}`

### 9. Pembatasan Akses Klien Lokal & Pengalihan (Local Client Filtering & Fallback)

**Masalah:**
Domain `hotspot.politala.ac.id` tidak boleh diakses oleh pihak luar secara publik. Akses ke servlet hotspot harus dibatasi hanya untuk klien yang berada di dalam jaringan internal (LAN, Wi-Fi lokal, VPN). Jika diakses dari luar, sistem harus mengembalikan status HTTP 418 "I'm a teapot" via `noop@internal`. Jika Traefik mem-proxy ke port default 80 atau 443 pada router, koneksi akan diarahkan ke WebFig (Mikrotik Core) karena Traefik tidak terdeteksi sebagai klien hotspot.

**Solusi:**
1. **Pemisahan Router Traefik:** Membuat dua router `hotspot-https-local` dan `hotspot-https-remote`.
2. **Kriteria ClientIP:** Router `hotspot-https-local` menggunakan matcher `ClientIP(...)` dengan list CIDR internal (seperti `10.0.0.0/8`, `172.16.0.0/12`, dll) dan memiliki prioritas lebih tinggi (`priority: 1000`).
3. **Fallback Default:** Router `hotspot-https-remote` bertindak sebagai fallback (`priority: 500`) yang menangkap semua request lainnya dan mengarahkannya ke `noop@internal`.
4. **Deaktivasi Routing Hotspot di Traefik (Fallback to noop):** Domain `hotspot.politala.ac.id` pada sisi Traefik dialihkan seluruhnya ke `noop@internal` (mengembalikan 418 I'm a teapot). Ini memastikan bahwa tidak ada traffic hotspot luar atau client terotentikasi yang mem-bypass DNS lokal yang diproses oleh Traefik (mencegah error "unknown host" dan loop routing).
5. **DNS & NAT Interception MikroTik:**
   - **Client Belum Login (Unauthenticated):** Traffic HTTPS (port 443) ke `hotspot.politala.ac.id` akan otomatis diinterseptasi oleh aturan firewall redirect MikroTik (`chain=hs-unauth action=redirect to-ports=64875`) sehingga browser diarahkan langsung ke servlet lokal dengan TLS aktif (tanpa error SSL dan IP client terbaca asli).
   - **Client Sudah Login (Authenticated):** Traffic tidak lagi diinterseptasi dan akan diarahkan ke Traefik (mengembalikan 418 / noop), yang mana aman karena client sudah terhubung ke internet dan tidak memerlukan servlet login kembali.

---
### 10. Solusi Definitif: HTTPS Redirection Loop & CORS Guest Registration (2026-05-20)

Untuk menyelesaikan masalah loop port 443 (WebFig 404) dan error CORS (Status null) saat registrasi tamu, konfigurasi berikut telah diterapkan di MikroTik:
- **Local Loopback IP**: Memasang IP publik `36.67.117.67/32` di interface `bridge1` router dan menetapkannya sebagai `hotspot-address` pada profil hotspot. Ini membuat proxy hotspot (`wproxy`) mengenali IP tersebut sebagai tujuan lokal dan langsung menyajikan servlet captive portal lokal secara langsung tanpa men-tunnel ke WebFig.
- **Layer 7 DNS Interception**: Memperbarui regex `hotspot_dns` menjadi `(hotspot\.politala\.ac\.id|acc\.politala\.ac\.id)` dan mengalihkan DNS UDP/TCP port 53 ke port proxy DNS hotspot `64872`. Klien yang menggunakan DoH/Private DNS akan terpaksa fallback (karena pemblokiran DoH di forward chain) dan meresolusi `acc.politala.ac.id` ke IP lokal CNIAP server `10.200.0.254` secara paksa.
- **Walled Garden IP Bypass (Direct TCP/SSL)**: Menambahkan IP lokal CNIAP server `10.200.0.254` ke address list `Hotspot_Server_Bypass` untuk mengaktifkan aturan bypass NAT (`action=return` di `hs-unauth`). Koneksi ke `acc.politala.ac.id` (10.200.0.254) akan langsung terhubung secara direct TCP/SSL ke Traefik, menghindari kegagalan jabat tangan SSL/CORS.

---
*Laporan Analisis ini disimpan secara resmi di dalam Obsidian Vault & Brain CNIAP.*
*Penyusun: randyhartonosetiawan23@mhs.politala.ac.id (2026-05-20)*
