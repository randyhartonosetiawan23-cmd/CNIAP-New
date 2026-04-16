---
title: "Analisis Arsitektur dan Keamanan VPN (Headscale & Headplane)"
date: 2026-02-20
author: "CNIAP AI Engineer"
category: "Analysis"
tags: ["vpn", "headscale", "headplane", "security", "zero-trust", "2026"]
---

# Analisis Arsitektur dan Keamanan VPN (Headscale & Headplane)

**Tanggal Verifikasi:** 20 Februari 2026  
**Status Eksekusi:** Validasi Arsitektur, Integrasi, dan Hardening  
**Target Komponen:** Headscale (Controller), Headplane (UI), Caddy, Traefik, dan Kebijakan Akses (ACL)

---

## 1. Validasi Arsitektur dan Layering (Standar 2026)

Berdasarkan investigasi terhadap tumpukan VPN yang berjalan di lingkungan CNIAP (`/home/ict-sysadmin/headscale-vpn/`), arsitektur telah dibangun dengan standar modern yang menekankan Zero Trust dan pemisahan _control plane_ dengan _data plane_.

### Komponen Utama:
- **Headscale Controller (v0.28.0):** Bertindak sebagai _coordination server_ open-source alternatif dari Tailscale Control Panel. Versi ini adalah _stable release_ terbaru per Februari 2026. 
- **Headplane UI (v0.6.2-beta.5):** UI manajemen front-end modern berbasis web untuk mengelola Headscale. Headplane membaca konfigurasi Headscale secara real-time dan mengeksekusi perintah manajemen.
- **Caddy (Reverse Proxy Internal):** Digunakan sebagai jembatan _secure proxy_ di internal _docker network_ (`headscale_network`), melayani Headplane di port `29500` yang diproksikan ke dalam Headscale.
- **Traefik (Gateway Utama):** Bertindak sebagai pintu masuk dari luar (port `443` dan `8443`), dengan rule ketat membatasi akses ke controller Headscale dan UI manajemen (Caddy).

Arsitektur ini **memenuhi prinsip berlapis** karena control plane VPN tidak terekspos langsung tanpa melewati gateway Traefik yang memiliki validasi header dan CORS (_Cross-Origin Resource Sharing_) yang kuat.

---

## 2. Pemeriksaan Integrasi antar Layer & No-Gap Integration

### Integrasi Traefik Endpoint:
- Akses ke `https://acc.politala.ac.id/headscale` dan path terkait (`/ts2021`, `/map`, `/derp`) diarahkan ke `headscale-controller:8080`.
- Terdapat port dedicatd `8443` khusus untuk Headscale VPN Controller agar klien Tailscale dapat terhubung langsung tanpa interferensi dari router HTTP web konvensional. 

### Integrasi Embedded DERP:
- Setup menggunakan _Embedded DERP_ (Relay server pengalihan TLS) khusus dengan _region ID_ `999` (bernama "Headscale Embedded DERP (Politala)"). Ini memastikan fallback traffic NAT traversal dilakukan secara mandiri di infrastruktur Politala, mengurangi latensi dan dependensi pihak ketiga.

### Integrasi Resolusi DNS (MagicDNS):
- DNS sepenuhnya dikelola oleh Headscale (_override_local_dns: true_) dengan MagicDNS diaktifkan pada domain base `vpn.politala.ac.id`. Nameserver menggunakan Cloudflare (`1.1.1.1`). Ini menjamin konsistensi _name resolution_ untuk seluruh node VPN.

---

## 3. Analisis Akses Keamanan, Hardening, dan Kebijakan ACL

### Hardening Control Plane (Zero Warning & Security):
- Konfigurasi `docker-compose` menetapkan limit memory dan CPU pada kontainer untuk mencegah DoS internal sistem.
- Opsi `security_opt: no-new-privileges:true` diterapkan secara persisten di Headscale dan Headplane untuk memblokir ekskalasi _privilege_.
- **OIDC (Single Sign-On)** saat ini dinonaktifkan / _commented out_. Klien diautentikasi dengan pre-authentication keys (API Keys) secara ketat, meskipun untuk standard enterprise 2026, menyalakan OIDC (misal via Keycloak lokal) akan menjadi _best practice_ lanjutan.

### Kebijakan Kontrol Akses (ACL) - `acl_production.json`:
Berdasarkan dokumen `acl_production.json`, kebijakan ACL saat ini menerapkan segmentasi perizinan antara admin dan akses layanan Smart Campus (Zero-Trust basis):

1. **Grup Admin:** 
   - Hanya `"pbl-ict@politala.ac.id"` dan `"randyhartonosetiawan23@mhs.politala.ac.id"`.
   - Diperbolehkan mengakses semua port dan protokol secara penuh (`*:*`), bertindak sebagai otoritas _God Mode_.
2. **Akses Universal (Whitelist Terbatas):**
   - Semua perangkat VPN (`*`) diizinkan mengakses resource Smart Campus spesifik pada IP `10.200.0.169` hanya di port `80`, `443`, dan `8080`. Implementasi ini mencegah lateral movement dari klien biasa ke subnet server inti yang lain.
3. **Headscale SSH:**
   - Diaktifkan secara _native_ dengan kontrol akses `action: accept` di mana Grup Admin dapat masuk sebagai user `root` atau `ict-sysadmin` terhadap node VPN bertag `tag:server`. Ini memodernisasi infrastruktur Bastion SSH dengan protokol WireGuard berbasis kunci asimetris internal (mengurangi ancaman brute-force TCP 22 biasa).

---

## 4. Analisis Skalabilitas, Redundansi & Kesimpulan

### Kesimpulan Kondisi Saat Ini:
- Stack VPN **sangat siap untuk sistem enterprise / production**. Pemisahan proxy internal antar UI manajemen (Headplane via Caddy) dan Headscale via Traefik menunjukkan kedewasaan desain jaringan.
- Alur _subnet routing_ diatur dengan matang di Traefik (Whitelist CIDR: `100.64.0.0/24`, `10.0.0.0/8`, `10.200.0.0/16`, dll) menunjukkan ekosistem VPN diakui secara legal sebagai jalur jaringan korporat yang sah di `acc.politala.ac.id`.

### Rekomendasi (Future Action / No-Gap Policy):
1. **OIDC Integration:** Menimbang pengabaian login legacy, mengaktifkan integrasi OIDC di `config.yaml` dengan sistem Auth / IAM Politala masa depan akan memberikan _audit trail_ login berbasis single source IAM.
2. **Monitoring / Metrics:** Metrik Headscale dipublikasikan di port `9090` (`metrics_listen_addr`). Perlu dikonfirmasi ulang bahwa service penarik dari ekosistem Prometheus (seperti service _Zabbix_ atau node scraper) mengonsumsi endpoint metrik ini untuk memberikan peringatan dini atas _tunnel instability_.

*Dokumen ini merupakan hasil verifikasi analisis murni berdasar kondisi riil server pada Februari 2026 sebagai Single Source of Truth.*
