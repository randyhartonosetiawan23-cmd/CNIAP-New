# Bugfix UX Forced Password Change - No Fallback

Perubahan ini menyesuaikan alur ganti password paksa agar tidak mengganggu pengguna normal.

## Keputusan logika

1. Frontend tidak lagi memeriksa `GET /user/check` untuk semua login.
2. `GET /user/check?username=...` hanya dipanggil jika password yang diketik sama dengan username.
3. Jika password tidak sama dengan username, frontend langsung submit login ke MikroTik.
4. Fallback forced-change dimatikan. Jika API check gagal, timeout, CORS error, atau respons tidak dikenali, frontend tidak memaksa user masuk ke halaman ganti password.
5. Forced change hanya terjadi jika API berhasil dan mengembalikan `must_change_password: true` atau format setara.

## Password baru

Validasi password baru dilonggarkan untuk UX:

- Wajib diisi.
- Konfirmasi harus cocok.
- Maksimal 128 karakter mengikuti batas input.
- Tidak lagi wajib 8 karakter, huruf besar/kecil, angka, simbol, atau berbeda dari username/password lama pada sisi frontend.

Catatan: jika backend tetap punya validasi sendiri, backend masih dapat menolak password tertentu. Frontend sekarang tidak menambah aturan kompleks di luar kebutuhan minimal UI.
