# Lingkungan Produksi (Production Environment Setup)

Pedoman konfigurasi server untuk menjalankan CNIAP dalam mode Produksi yang aman, stabil, dan berkinerja tinggi.

---

## 1. Persiapan Server OS (Linux Hardening)

Sebelum menginstal aplikasi, OS (Ubuntu Linux 24.04 LTS recommended) wajib dikeraskan:
1.  **User**: Buat user `cniap` (non-root) untuk operasional. Disable root login via SSH.
2.  **Firewall**: Konfigurasi UFW (Uncomplicated Firewall).
    *   Allow: 22 (SSH - Restricted IP), 80 (HTTP), 443 (HTTPS).
    *   Deny: Semua port lain (terutama 5432, 6379, 8000).
3.  **Time Sync**: Pastikan NTP aktif (`chrony`) agar 2FA dan Log akurat.
4.  **Updates**: Aktifkan *Unattended Upgrades* untuk patch keamanan OS otomatis.

---

## 2. Persiapan Runtime (Docker)

1.  **Install Docker Engine**: Gunakan repositori resmi Docker (bukan snap).
2.  **Log Rotation**: Konfigurasi daemon Docker untuk merotasi log container (max-size 10m, max-file 3) agar disk tidak penuh.
3.  **Resource Limits**: Hindari container memakan 100% RAM/CPU dengan menetapkan `deploy.resources.limits` di docker-compose.

---

## 3. Variabel Lingkungan (.env)

Buat file `.env.production` berdasarkan template. Kunci kritis yang wajib diganti:
*   `SECRET_KEY`: String acak panjang (64 char) untuk tanda tangan JWT.
*   `POSTGRES_PASSWORD`: Password database yang kuat.
*   `DOMAIN_NAME`: Domain publik (misal: `nms.univ.ac.id`).
*   `ENVIRONMENT`: Set ke `production` (mematikan Docs Swagger publik, debug trace).

---

## 4. Sertifikat SSL (HTTPS)

Jangan pernah menjalankan produksi di HTTP.
*   Gunakan **Let's Encrypt** (via Certbot) untuk sertifikat gratis otomatis.
*   Mapping volume sertifikat ke container Nginx.

---

## 5. Prosedur Deployment

```bash
# 1. Pull Image Terbaru
docker compose pull

# 2. Backup Database (Safety First)
./scripts/backup_db.sh

# 3. Restart Layanan (Zero Downtime jika Swarm, Low Downtime jika Compose)
docker compose up -d --remove-orphans

# 4. Prune Image Lama
docker image prune -f
```
