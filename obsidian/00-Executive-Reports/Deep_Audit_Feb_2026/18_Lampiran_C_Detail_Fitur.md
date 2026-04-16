---
title: "LAMPIRAN C: DETAIL FITUR & KEBIJAKAN (RBAC & POLICY)"
tags: [skripsi, appendix, verified]
status: Done
created: 2026-08-01
updated: 2026-01-28
---

# LAMPIRAN C: DETAIL FITUR DAN KEBIJAKAN SISTEM

Lampiran ini berisi spesifikasi teknis mendalam mengenai konfigurasi manajemen hak akses (*RBAC*), kebijakan kualitas layanan (*QoS*), dan aturan bandwidth yang diterapkan pada CNIAP.

## C.1 Matriks Kontrol Akses (RBAC Matrix)
Sistem menerapkan 3 tingkatan peran pengguna (*User Role*) dengan matriks izin sebagai berikut:

| Modul Fitur | Endpoint API | Role: SUPERUSER | Role: OPERATOR | Role: USER |
| :--- | :--- | :---: | :---: | :---: |
| **User Management** | `POST /users` (Create) | ✅ | ✅ | ❌ |
| | `DELETE /users/{id}` | ✅ | ❌ | ❌ |
| **Hotspot Voucher** | `POST /vouchers/generate` | ✅ | ✅ | ❌ |
| **Billing/Quota** | `PUT /billing/refill` | ✅ | ✅ | ❌ |
| **System Check** | `GET /health` | ✅ | ✅ | ✅ |
| **NetFlow Analytics** | `GET /analytics/traffic` | ✅ | ✅ | ❌ |
| **Audit Logs** | `GET /audit/logs` | ✅ | ❌ | ❌ |
| **Self Service** | `PUT /users/me/password` | ✅ | ✅ | ✅ |

> [!NOTE]
> **Superuser** memiliki akses absolut termasuk menghapus data (*Hard Delete*).
> **Operator** hanya memiliki akses operasional harian (non-destruktif).
> **User** terbatas pada fitur mandiri (*Self-Service*).

## C.2 Kebijakan QoS (Quality of Service Policies)
Profil bandwidth dikonfigurasi menggunakan format JSON standar yang dikirim ke Mikrotik via API RADIUS.

### Profil 1: Mahasiswa (Standard)
```json
{
  "profile_name": "STUDENT_TIER_1",
  "ratelimit": {
    "rx_rate": "5M",
    "tx_rate": "5M",
    "burst_rate": "10M",
    "burst_threshold": "4M",
    "burst_time": "30s"
  },
  "priority": 8
}
```
*   **Analisis**: Mahasiswa mendapat 5Mbps dedikasi, dengan kemampuan *Burst* hingga 10Mbps selama 30 detik pertama untuk mempercepat loading halaman web awal.

### Profil 2: Dosen / Staff (Premium)
```json
{
  "profile_name": "STAFF_TIER_GOLD",
  "ratelimit": {
    "rx_rate": "50M",
    "tx_rate": "50M",
    "min_rate": "10M"
  },
  "priority": 1
}
```
*   **Analisis**: Dosen memiliki prioritas trafik tertinggi (1) dengan garansi bandwidth minimum (*CIR*) 10Mbps saat jaringan padat.

## C.3 Mekanisme Fair Usage Policy (FUP)
Sistem menerapkan FUP otomatis berbasis kuota harian:
*   **Kuota Harian**: 2 GB / User.
*   **Aksi Penuh**: Kecepatan diturunkan menjadi **512 Kbps** (Throttling).
*   **Reset**: Otomatis setiap jam 00:00 WITA.

```python
# Sudo Code Logic FUP
if user.daily_usage > 2_000_000_000:
    radius_client.send_coa(
        username=user.id,
        attributes={
            "Mikrotik-Rate-Limit": "512k/512k"
        }
    )
```

## C.4 Spesifikasi Voucher & Billing
Sistem mendukung monetisasi hotspot dengan aturan billing yang fleksibel.

### Format Voucher
Voucher digenerate menggunakan algoritma *Cryptographically Secure Pseudo-Random Number Generator (CSPRNG)*.
*   **Panjang**: 12 Karakter (Alphanumeric).
*   **Format**: `ABCD-1234-WXYZ` (Human Readable).
*   **Masa Aktif**: Dihitung sejak login pertama (*First Logon*).

### Skema Harga (Pricing Tier)
| Paket | Durasi | Kuota | Harga (IDR) |
| :--- | :--- | :--- | :--- |
| **HOURLY** | 1 Jam | Unlimited | Rp 2.000 |
| **DAILY** | 24 Jam | 5 GB | Rp 5.000 |
| **WEEKLY** | 7 Hari | 20 GB | Rp 25.000 |
| **MONTHLY** | 30 Hari | 100 GB | Rp 75.000 |

## C.5 Domain Topologi & Discovery
CNIAP memiliki kemampuan untuk memetakan perangkat jaringan secara otomatis.
*   **Metode Discovery**: ARP Scan & SNMP Walk.
*   **Interval**: Setiap 15 Menit.
*   **Data Poin**: MAC Address, IP Address, Hostname, Vendor (OUI).


---

[⬅️ Sebelumnya](Lampiran_B_Konfigurasi_Perangkat.md) &nbsp;&nbsp;&nbsp; [[00_Daftar_Isi_Laporan|🏠 Daftar Isi]] &nbsp;&nbsp;&nbsp; Akhir 🏁
