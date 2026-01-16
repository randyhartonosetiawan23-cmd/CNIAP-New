# Integrasi Sistem Eksternal (Source Integrations)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Integration Team

---

Panduan teknis bagaimana CNIAP berkomunikasi dengan ekosistem perangkat keras dan layanan pihak ketiga.

---

## 1. Integrasi Perangkat Jaringan (Southbound)

### A. SNMP (Simple Network Management Protocol)

* **Versi**: Mendukung v2c (Legacy) dan v3 (Secure - AuthPriv).
* **Fungsi**: Polling status interface, CPU, Memory, dan menerima Traps (Link Up/Down).
* **Engine**: Ditangani oleh **Go Engine** (Gossnmp) untuk *high-concurrency polling*.

### B. SSH / CLI

* **Library**: `Scrapli` (Python) untuk interaksi CLI cepat.
* **Fungsi**: Push konfigurasi, backup config, reboot, upgrade firmware.

### C. RADIUS (Remote Authentication Dial-In User Service)

* **Protokol**: UDP 1812 (Auth), 1813 (Acct).
* **Standar**: RFC 2865, RFC 2866.
* **Fitur**: Dynamic VLAN assignment berdasarkan Group User.

---

## 2. Integrasi Layanan (Northbound/Lateral)

### A. Payment Gateway (Midtrans)

* **Metode**: Webhook (HTTP POST) Notification.
* **Keamanan**: Verifikasi `Signature-Key` (SHA512 dari OrderID + Status + Code + ServerKey).
* **Flow**: User Checkout -> Snap Token -> Payment -> Webhook -> CNIAP Activates Voucher.

### B. Notifikasi (Email & Chat)

* **SMTP**: Menggunakan relay lokal atau layanan transaksional (SendGrid/Mailgun) untuk pengiriman email massal (Voucher/OTP).
* **Telegram/Slack**: Mengirim alert operasional (Server Down, High Load) ke grup chat teknisi via Bot API.

### C. Zabbix (Monitoring Eksternal)

* **Integrasi Dua Arah**:
    1. CNIAP menarik data dari Zabbix API untuk ditampilkan di Dashboard.
    2. CNIAP mengirim data bisnis ke Zabbix Trapper untuk monitoring aplikasi.

---

> *"Integration is the bridge between islands of information."*
