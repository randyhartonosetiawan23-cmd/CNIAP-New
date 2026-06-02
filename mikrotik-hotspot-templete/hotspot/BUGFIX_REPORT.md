# Bugfix Report — Login, Mobile Input, dan Mandatory Password Change

## Masalah yang ditemukan

1. Revisi sebelumnya memakai `POST /api/public/portal/password/check`, padahal backend yang tersedia memakai `GET /api/public/portal/user/check?username=<username>` untuk mendeteksi `must_change_password`.

2. Fallback berbasis `username === password` dihapus dari alur forced change. Kondisi `username === password` hanya dipakai sebagai trigger untuk mengecek API, bukan sebagai alasan otomatis membuka forced change.

3. Pada iPhone/mobile, input password berpotensi sulit diedit per karakter karena ukuran font input kecil dan toggle password dapat mengganggu fokus/kursor.

4. Pada forced change, username dan password lama tidak boleh ditampilkan atau diedit ulang oleh pengguna, tetapi backend tetap membutuhkan `username`, `current_password`, dan `new_password` pada endpoint `POST /password/change`.

## Perbaikan yang diterapkan

1. Manual login sekarang memanggil:

```text
GET https://acc.politala.ac.id/api/public/portal/user/check?username=<username>
```

Jika respons memuat `must_change_password: true`, pengguna diarahkan ke:

```text
change-password.html?force=1&user=<username>
```

2. Endpoint `POST /password/check` tidak lagi dipakai.

3. Forced-change fallback lokal dinonaktifkan secara default:

```js
userCheckFailMode: 'block'
```

Jika `user/check` timeout, CORS error, 500, 404, atau respons tidak dikenali, portal tidak membuka forced change dan memblokir login akun awal. Ini mencegah akun default `username=password` melewati kewajiban ganti password.

4. Password lama tidak dikirim melalui URL. Nilainya hanya disimpan sementara di `sessionStorage` dengan TTL 10 menit, lalu dipakai oleh `change-password.html` saat mengirim:

```json
{
  "username": "...",
  "current_password": "...",
  "new_password": "..."
}
```

5. Pada mode forced change, halaman `change-password.html` hanya menampilkan `Password baru` dan `Konfirmasi password baru`. Field username dan password lama disembunyikan, dikunci, dan dipakai internal saja.

6. Perbaikan input mobile tetap dipertahankan:

- Input password/username memakai `font-size: 16px` untuk menghindari auto-zoom iOS.
- `autocapitalize="none"`, `autocorrect="off"`, dan `spellcheck="false"` dipasang pada input relevan.
- Toggle tampil/sembunyikan password mempertahankan fokus dan posisi kursor.
- CSS input memakai `user-select: text`, `caret-color`, dan `touch-action: manipulation`.

## Endpoint final

- `GET /api/public/portal/user/check?username=<username>`
- `POST /api/public/portal/password/change`
- `POST /api/public/portal/guest/register-mac`
