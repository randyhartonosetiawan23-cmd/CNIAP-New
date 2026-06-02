# Final Forced Password Change Rule

Perubahan final pada flow login hotspot:

1. Frontend hanya memanggil endpoint `GET /api/public/portal/user/check?username=...` jika password yang diketik **persis sama** dengan username (`username === password`).
2. Jika password tidak sama dengan username, frontend tidak melakukan pengecekan API dan langsung menyerahkan login ke MikroTik/RADIUS. Jika kredensial salah, RADIUS/MikroTik yang akan menolak.
3. Jika `username === password`, pengecekan `/user/check` wajib berhasil.
4. Jika `/user/check` mengembalikan `must_change_password: true`, user dialihkan ke `change-password.html` dan hanya mengisi password baru + konfirmasi. Username dan password lama disimpan sementara di `sessionStorage`, tidak ditampilkan.
5. Jika `/user/check` berhasil dan `must_change_password` bernilai false, login normal dilanjutkan.
6. Jika `/user/check` gagal, timeout, CORS error, 404/500, atau respons tidak dikenali, login diblokir untuk mencegah akun default `username=password` melewati kewajiban ganti password.
7. Validasi frontend untuk password baru dibuat longgar: wajib diisi, konfirmasi harus cocok, dan maksimal 128 karakter. Tidak ada paksaan huruf besar, angka, simbol, atau panjang minimum.

Catatan: jika backend `POST /password/change` masih menerapkan kebijakan password tertentu, backend tetap dapat menolak password meskipun frontend sudah dilonggarkan.
