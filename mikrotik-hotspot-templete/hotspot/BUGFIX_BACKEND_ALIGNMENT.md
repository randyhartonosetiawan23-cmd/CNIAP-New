# Backend Alignment Report - Password Flow

## Perubahan utama

1. Deteksi wajib ganti password sekarang mengikuti kontrak backend yang tersedia:
   `GET https://acc.politala.ac.id/api/public/portal/user/check?username=<username>`.

2. Endpoint `POST /password/check` tidak lagi dipakai. Revisi sebelumnya memakai endpoint itu sehingga tidak sesuai dengan backend yang dijelaskan.

3. Forced change tidak memakai fallback. `GET /user/check` hanya dipanggil ketika password yang diketik sama dengan username. Jika password tidak sama, portal langsung meneruskan login normal ke MikroTik. Jika API gagal atau respons tidak dikenali, portal tidak membuka form ganti password paksa.

4. Jika `must_change_password === true`, portal menyimpan username dan password lama hanya di `sessionStorage` sementara, lalu redirect ke:
   `change-password.html?force=1&user=<username>`.

5. Pada mode forced change, halaman `change-password.html` hanya menampilkan password baru dan konfirmasi password baru. Username dan password lama tidak ditampilkan, tidak bisa diedit, dan hanya dipakai internal untuk payload `POST /password/change`.

## Endpoint yang digunakan

- `GET /api/public/portal/user/check?username=<username>` untuk mengecek status wajib ganti password.
- `POST /api/public/portal/password/change` untuk mengganti password.
- `POST /api/public/portal/guest/register-mac` untuk akses tamu.

## Catatan keamanan

Password lama tidak dikirim lewat URL. Password lama hanya disimpan sementara di `sessionStorage` browser dengan TTL 10 menit agar dapat dipakai setelah redirect ke `change-password.html`.
