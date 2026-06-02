# Audit Ringkas Template Awal dan Perbaikan

## Risiko yang ditemukan pada template awal

1. **Penyimpanan kredensial di browser**
   - File awal memiliki `CredentialManager` berbasis `localStorage` dan auto-login.
   - Walaupun password dienkripsi, kunci dan ciphertext tetap berada di sisi klien. Pada captive portal, risiko meningkat karena perangkat sering dipakai bergantian.

2. **Password dikirim melalui URL/sessionStorage**
   - Alur ganti password awal membawa `oldpass` melalui query string dan menyimpan password baru untuk auto-login.
   - Query string dapat masuk riwayat browser, log proxy, log server, atau screenshot pengguna.

3. **Beberapa penggunaan `innerHTML` untuk data dinamis**
   - Ada rendering pesan dari API atau translation map menggunakan `innerHTML`.
   - Bagian yang memuat data dari API dapat menjadi risiko XSS bila backend mengirim nilai tidak terkontrol.

4. **Guest login tidak konsisten dengan CHAP**
   - Pada template awal, guest login dapat mengisi username/password lalu submit form manual secara langsung.
   - Pada mode HTTP-CHAP, submit seharusnya memakai MD5 challenge-response seperti login resmi.

5. **Fallback password tamu hardcoded**
   - Template awal memiliki fallback password tamu statis.
   - Password fallback statis berisiko disalahgunakan jika diketahui atau terbaca dari file template.

6. **Ekspos detail internal**
   - Pesan error dan debug log terlalu informatif untuk halaman publik.
   - Detail internal sebaiknya masuk log admin, bukan ditampilkan pada pengguna hotspot.

## Perbaikan dalam paket revisi

- Auto-login dan penyimpanan password browser dihapus.
- Passing password via URL/sessionStorage/postMessage dihapus.
- Rendering data dinamis dipindahkan ke `textContent`.
- Guest login memakai fungsi submit yang sama dengan login resmi dan menghormati HTTP-CHAP.
- Fallback password tamu hardcoded dihapus.
- Pesan error dibuat generik dan tidak membocorkan detail RADIUS/router.
- UI dirapikan menjadi layout modern dua panel, responsif, kontras jelas, dan tanpa dependency eksternal.

## Batasan

Tidak ada template HTML yang bisa menjamin keamanan penuh sendirian. Validasi akhir tetap harus dilakukan pada konfigurasi Hotspot profile, RADIUS/backend, sertifikat, firewall, DNS, dan Walled Garden.
