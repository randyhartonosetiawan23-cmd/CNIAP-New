# Final UX Notes

Revisi ini difokuskan pada captive portal yang ringkas, jelas, dan profesional.

Perubahan utama:
- Hero card dihapus sepenuhnya.
- Strip biru dekoratif pada bagian atas card dihapus.
- Identitas Politala tetap dipertahankan melalui logo, nama institusi, dan warna tombol utama.
- Placeholder username disesuaikan menjadi `NIM / NIK / NIP / username`.
- Tombol tampil/sembunyikan password memakai ikon mata, bukan teks panjang.
- Opsi `Ingat username` sejajar dengan `Lupa password?`.
- Modal lupa password dikembalikan dengan arahan WhatsApp ICT dan daftar informasi yang perlu dikirim.
- Panduan dan Syarat & Ketentuan tetap tersedia tanpa memenuhi halaman login.
- Forced password change tetap dilakukan di halaman login agar pengguna tidak perlu mengisi username dan password lama dua kali ketika password awal sama dengan username.

Catatan keamanan:
- Password tidak disimpan di localStorage/sessionStorage.
- Remember hanya menyimpan username yang sudah disanitasi.
- Password lama pada forced password change hanya berada sementara di memori halaman yang sama dan tidak dikirim melalui URL.
