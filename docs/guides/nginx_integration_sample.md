# Panduan Integrasi Nginx (Existing Server)

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

Jika di server Anda sudah ada Nginx (untuk NAS), **jangan install Nginx baru**. Cukup tambahkan konfigurasi ini ke Nginx yang sudah ada.

## Strategi: "Host Reverse Proxy"
Nginx di Host (Windows/Linux Server) akan menerima request dari user, lalu meneruskannya ke **Docker Container** yang berjalan di port `3000` (Frontend) dan `8000` (Backend).

### Langkah 1: Tentukan Domain
Misalnya:
*   NAS: `nas.kampus.local` (Sudah ada)
*   NMS: `nms.kampus.local` (Baru)

### Langkah 2: Tambah Config Block
Edit file config Nginx Anda (biasanya di `/etc/nginx/sites-available/default` atau buat file baru di `/etc/nginx/sites-available/nms.conf`), lalu masukkan ini:

```nginx
# 1. FRONTEND (Vite / React SPA)
server {
    listen 80;
    server_name nms.kampus.local;

    location / {
        # Arahkan ke IP Docker Host (localhost) port 3000
        proxy_pass http://127.0.0.1:3000;
        
        # Standard Proxy Headers
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

# 2. BACKEND (FastAPI / API Docs)
# Anda bisa pakai subdomain terpisah (api.nms...) atau path prefix (/api)
server {
    listen 80;
    server_name api.nms.kampus.local;

    location / {
        # Arahkan ke IP Docker Host (localhost) port 8000
        proxy_pass http://127.0.0.1:8000;
        
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### Penjelasan Kenapa Tidak Perlu Nginx di "Dalam" Docker Dev
Di lingkungan Development (WSL), kita butuh kecepatan dan kepraktisan. Kita mengakses `localhost:3000` secara langsung.
Menambahkan Nginx di dalam `docker-compose.dev.yml` hanya akan menambah lapisan kompleksitas yang belum perlu saat Anda masih fokus coding fitur.

Nanti saat **Production**, baru kita putuskan apakah mau pakai "Gateway Container" (Nginx dalam Docker) atau tetap ikut "Host Nginx" seperti config di atas.
