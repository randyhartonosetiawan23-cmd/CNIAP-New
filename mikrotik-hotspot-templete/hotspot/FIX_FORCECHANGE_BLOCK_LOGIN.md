# Fix Force Change Tidak Boleh Bypass Login

Perubahan ini memperbaiki kasus akun awal `username == password` langsung login tanpa masuk ganti password.

## Aturan final

1. Jika password yang diketik berbeda dari username, portal tidak memanggil `/user/check` dan langsung login normal ke MikroTik.
2. Jika password yang diketik sama dengan username, portal wajib memanggil `GET /api/public/portal/user/check?username=...`.
3. Jika API mengembalikan `must_change_password: true`, pengguna diarahkan ke `change-password.html` dan hanya melihat input password baru + konfirmasi.
4. Jika API berhasil dan `must_change_password` false, login normal dilanjutkan.
5. Jika API gagal, timeout, CORS error, 404/500, atau respons tidak dikenali, login akun awal diblokir. Ini bukan fallback; ini guard agar akun awal tidak bisa melewati kewajiban ganti password.

## Catatan integrasi

Frontend sekarang membaca flag `must_change_password` secara lebih toleran, termasuk jika field berada di objek `data` atau struktur nested lain.
