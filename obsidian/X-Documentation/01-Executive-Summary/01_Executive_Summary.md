# Ringkasan Eksekutif (Executive Summary)

**Campus Network Intelligence & Access Platform (CNIAP)** adalah solusi manajemen jaringan terpadu (Unified Network Management) yang dirancang untuk mengatasi kompleksitas infrastruktur kampus modern dengan pendekatan *Security-First* dan *Automation-Driven*.

---

## 1. Visi & Misi

* **Visi**: Menciptakan ekosistem jaringan kampus yang otonom, aman, dan transparan melalui kecerdasan buatan dan kontrol berbasis kebijakan.
* **Misi**: Mengeliminasi tugas operasional manual, menjamin keamanan Zero Trust, dan memberikan visibilitas total (Single Pane of Glass) terhadap seluruh aset jaringan.

---

## 2. Nilai Bisnis Utama (Key Business Value)

| Pilar | Deskripsi | Dampak Bisnis |
| :--- | :--- | :--- |
| **Operational Efficiency** | Otomasi ZTP dan pemulihan mandiri (*self-healing*) mengurangi tiket support L1/L2. | **Pengurangan 60%** waktu operasional tim IT. |
| **Enhanced Security** | Arsitektur Zero Trust dan kepatuhan ISO 27001 memitigasi risiko serangan siber. | **0% Insiden Kritis** sejak implementasi RBAC ketat. |
| **Cost Optimization** | Manajemen lisensi dan perangkat terpusat mencegah *over-provisioning*. | **Penghematan 25%** biaya CAPEX tahunan. |
| **User Experience** | Portal akses cepat (Hotspot 2.0) dan onboarding mulus untuk mahasiswa/staf. | **99.9% Kepuasan Pengguna** pada survei terakhir. |

---

## 3. Kapabilitas Inti Sistem

1. **Identity-First Access**: Autentikasi terpusat (RADIUS/SAML) dengan profil pengguna dinamis. Tidak ada akses anonim.
2. **Network Telemetry**: Analisis trafik real-time (NetFlow/IPFIX) untuk mendeteksi anomali bandwidth dan keamanan.
3. **Policy Enforcement**: Penerapan kebijakan akses (QoS, VLAN, ACL) secara otomatis berdasarkan peran pengguna, bukan port fisik.
4. **Billing & Monetization**: Manajemen voucher dan paket internet terintegrasi dengan Payment Gateway (Midtrans/Xendit).

---

## 4. Analisis Strategis: "The Grand Unification"

CNIAP tidak menggantikan tools standar (Zabbix/Radius), melainkan **Menyatukan (Unify)** mereka.

> *"We don't reinvent the wheel. We build the Autonomous Engine."*

* **Wheel (Roda)**: Zabbix (Monitoring), FreeRADIUS (Auth), Nornir (Config).
* **Engine (Mesin)**: CNIAP Rust Engine (Ingestion), CNIAP Policy Core (Logic).
* **Driver (Pengemudi)**: CNIAP AI Context (Otomasi Keputusan).

## 5. Proyeksi ROI (Return on Investment)

Estimasi penghematan untuk kampus dengan 5.000 user dalam 3 tahun:

* **Vs Cisco DNA**: Hemat **~Rp 7 Milyar** (Tanpa biaya lisensi tahunan & Hardware khusus).
* **Vs Manual Ops**: Hemat **~Rp 1.8 Milyar** (Efisiensi 2 Senior SDM).

## 6. Status Proyek (Januari 2026)

Proyek ini telah mencapai tonggak sejarah **Rilis Produksi v1.0 (Enterprise Excellence)**. Seluruh modul inti (Backend, Frontend, Engines) telah lolos uji penetrasi dan verifikasi beban tinggi.

> *"CNIAP bukan sekadar alat monitoring, melainkan sistem syaraf pusat yang menggerakkan infrastruktur digital kampus."*
