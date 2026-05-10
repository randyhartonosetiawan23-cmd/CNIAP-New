# Mikrotik Hotspot Portal - Politala NOC Series 2026

## Deskripsi
Template hotspot modern dengan standar keamanan *Industrial Stealth* dan fitur *Zero Trust*. Mendukung autentikasi Google SSO, Akun Resmi Politala (NIM/NIP), dan Akses Tamu berbasis MAC.

## Fitur Unggulan
1. **Network Status Monitoring**: Indikator "Server Active" real-time di header.
2. **Forced Password Change**: Mewajibkan ganti password pada login pertama melalui integrasi API CNIAP.
3. **Guest MAC Identity**: Akses tamu otomatis menggunakan format `guest_[MAC]` untuk monitoring per-perangkat.
4. **Local IP Routing**: Fitur untuk melakukan trafik API melalui jaringan lokal (10.200.0.254) guna meningkatkan keamanan dan kecepatan.

## Konfigurasi API (Untuk Admin)
Konfigurasi utama terdapat di bagian `<script>` pada file `login.html` dan `change-password.html` di bawah objek `systemConfig`:

```javascript
const systemConfig = {
    useLocalIp: true,              // Set ke true untuk menggunakan IP lokal (Default: true)
    publicBase: 'https://acc.politala.ac.id/api/public/portal',
    localBase: 'http://10.200.0.254/api/public/portal', // Sesuaikan dengan IP Server Backend
    // ...
};
```

### Cara Pindah ke IP Publik
Jika ingin menggunakan domain publik kembali, cukup ubah `useLocalIp` menjadi `false`.

## Keamanan
- **Walled Garden**: Pastikan domain `acc.politala.ac.id` atau IP `10.200.0.254` sudah masuk dalam daftar Walled Garden Mikrotik.
- **Privacy**: Semua data akses dicatat sesuai dengan kebijakan keamanan jaringan Politala.

---
© 2026 ICT Politeknik Negeri Tanah Laut
