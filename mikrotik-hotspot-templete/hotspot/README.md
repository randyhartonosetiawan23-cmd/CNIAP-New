# MikroTik Hotspot Template — Polished & Hardened

Paket ini adalah hasil revisi dari template awal. Fokus perubahan: keamanan sisi template, kompatibilitas Hotspot MikroTik, dan tampilan UI/UX yang lebih rapi, minimal, serta siap produksi.

## Perubahan utama

1. Menghapus fitur **Remember Me** dan auto-login berbasis penyimpanan password di browser.
2. Menghapus alur yang mengirim password lama atau password baru melalui URL, `sessionStorage`, `postMessage`, dan debug log.
3. Menghilangkan dependensi eksternal seperti CDN/font pihak ketiga. Template hanya memakai asset lokal dan endpoint API yang memang dibutuhkan.
4. Memperbaiki alur guest login agar menggunakan mekanisme submit yang sama dengan login resmi. Jika HTTP-CHAP aktif, guest login juga memakai hash CHAP sebelum submit.
5. Menghapus fallback password tamu hardcoded.
6. Mengganti rendering data dinamis dengan `textContent` dan nilai MikroTik `-esc` pada halaman status/logout untuk mengurangi risiko injeksi tampilan.
7. Menyederhanakan pesan error agar tidak membocorkan detail internal RADIUS/router ke pengguna.
8. Membuat UI lebih bersih, konsisten, responsif, dan mudah digunakan di perangkat mobile.

## File penting

- `login.html` — halaman login utama.
- `change-password.html` — halaman ganti password via API portal.
- `status.html` — status sesi pengguna.
- `logout.html` — ringkasan setelah logout.
- `css/portal.css` — stylesheet utama.
- `js/portal.js` — logika login, guest login, CHAP submit, dan modal.
- `js/change-password.js` — logika perubahan password.
- `md5.js` — tetap dipertahankan karena dibutuhkan oleh HTTP-CHAP MikroTik.

## Konfigurasi yang perlu dicek admin

Di `login.html`, bagian berikut dapat disesuaikan:

```javascript
window.PORTAL_CONFIG = {
  publicBase: 'https://acc.politala.ac.id/api/public/portal',
  enableGuestRegistration: true,
  enableForcedPasswordChange: true,
  userCheckEndpoint: 'https://acc.politala.ac.id/api/public/portal/user/check',
  guestEndpoint: 'https://acc.politala.ac.id/api/public/portal/guest/register-mac',
  passwordChangeEndpoint: 'https://acc.politala.ac.id/api/public/portal/password/change',
  userCheckFailMode: 'block',
  requestTimeoutMs: 3500,
  passwordChangeTimeoutMs: 7000
};
```

Endpoint `userCheckEndpoint` dipakai untuk mengecek status wajib ganti password melalui `GET /user/check?username=<username>`. Jika respons memuat `must_change_password: true`, portal menyimpan username dan password lama secara sementara di `sessionStorage`, lalu mengalihkan pengguna ke `change-password.html?force=1&user=<username>`.

Tidak ada forced-change fallback. Portal hanya memeriksa `user/check` ketika password yang diketik sama dengan username. Jika password tidak sama, login langsung diteruskan ke MikroTik. Jika `user/check` gagal, portal memblokir login akun awal agar kewajiban ganti password tidak bisa dilewati.

Di `change-password.html`, endpoint perubahan password dikonfigurasi melalui:

```javascript
window.CHANGE_PASSWORD_CONFIG = {
  publicBase: 'https://acc.politala.ac.id/api/public/portal',
  passwordChangeEndpoint: 'https://acc.politala.ac.id/api/public/portal/password/change'
};
```

Jika endpoint tersebut digunakan, pastikan domain `acc.politala.ac.id` hanya dibuka seperlunya melalui Walled Garden. Jangan membuka akses internet umum untuk pengguna yang belum login.

## Rekomendasi RouterOS

- Prioritaskan `login-by=https,http-chap,cookie` jika router memiliki sertifikat HTTPS yang valid.
- Jangan mengaktifkan `http-pap` kecuali login dilindungi HTTPS, karena HTTP-PAP mengirim username/password dalam bentuk plain text.
- Gunakan masa berlaku cookie yang pendek untuk area perangkat bersama.
- Pastikan folder template diunggah sebagai direktori `hotspot` atau direktori override yang ditentukan pada Hotspot profile.
- Batasi Walled Garden hanya ke endpoint yang benar-benar diperlukan.
- Uji minimal: login akun resmi, login tamu, gagal login, ganti password, status, dan logout.

## Catatan keamanan

Template ini sudah dikurangi permukaan serangannya, tetapi keamanan akhir tetap bergantung pada konfigurasi RouterOS, RADIUS/backend, sertifikat HTTPS, firewall, Walled Garden, dan kebijakan akun.


## UX-focused revision notes

This package includes an improved login and password-change flow:

- Remember username only; passwords are never stored by the template.
- Mobile layout prioritizes the login card before the information panel.
- Password-change flow clarifies that the user must still know the old password.
- Password-change page now includes a requirements checklist and clearer success action.
- Browser storage is limited to a sanitized username value under `hotspot.rememberedUsername.v1`.

Avoid replacing this with password-based auto-login. If persistent login is required, use RouterOS Hotspot cookie/session policy instead of JavaScript credential storage.

## UI polish update

Versi ini memakai visual yang lebih minimalis dan bersih: background lebih tenang, card lebih ringan, typography lebih stabil, tombol lebih jelas, serta mobile layout tetap memprioritaskan form login. Perubahan UI tidak menambahkan penyimpanan password atau dependensi eksternal.
