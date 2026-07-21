# Production Architecture: Secure Public vs Private Split

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

## 1. Konsep "Split-Horizon" (Pemisahan Total)
Anda menginginkan **NMS Admin** (Dashboard monitoring) **TIDAK BISA** diakses publik, tapi **Halaman Login Hotspot** (Guest Portal) **WAJIB** bisa diakses publik (User HP/Laptop).

Solusinya adalah membedakan **"Pintu Masuk" (Entry Point)** via Nginx.

```mermaid
graph TD
    %% Users
    Admin[👨‍💻 Admin IT]
    Guest[📱 Mahasiswa/Guest]
    
    %% Firewall / Network Layer
    subgraph guest_net ["Public / Guest Network (VLAN 20)"]
        AccessLimit{⛔ Firewall Block}
    end
    
    subgraph internal_net ["Internal / VPN Network (VLAN 10)"]
        VPN[🔒 VPN / Kabel LAN IT]
    end

    %% Application Layer
    subgraph server_prod ["Server Production (Ubuntu)"]
        Nginx[🚦 Nginx Reverse Proxy]
        
        subgraph docker_containers ["Docker Containers"]
            PortalApp["📱 Hotspot Portal UI<br/>(Route /portal)"]
            DashApp["⚙️ Admin Dashboard<br/>(Route /admin)"]
            Backend[🧠 Backend API + Radius]
        end
    end

    %% Flows
    Guest -- "buka wifi.kampus.ac.id" --> Nginx
    Nginx -- "Allow Public" --> PortalApp
    
    Guest -- "buka nms.kampus.ac.id" --> AccessLimit
    AccessLimit -- "❌ BLOCKED" --> Nginx
    
    Admin -- "buka nms.kampus.ac.id" --> VPN
    VPN --> Nginx
    Nginx -- "Allow Internal" --> DashApp
```

---

## 2. Implementasi Teknis "Google OAuth" di Hotspot
Ini tantangan klasik Captive Portal. User belum punya internet, tapi harus buka `google.com` untuk login.

### Solusi: "Walled Garden" (Taman Bertembok)
Anda harus melakukan setting di **Router Mikrotik/Controller** Anda (bukan di codingan server).
Anda harus **Whitelist/Allow** domain-domain Google *SEBELUM* user login. Jika tidak, halaman login Google tidak akan terbuka.

**Domain Wajib Whitelist (Walled Garden):**
*   `accounts.google.com`
*   `ssl.gstatic.com`
*   `fonts.googleapis.com`
*   `*.google.com`
*   `*.googleusercontent.com`
*   **(Server NMS Anda sendiri):** `wifi.kampus.ac.id`

---

## 3. Struktur Project (Repo)
**Tetap satukan dalam 1 Project (Monorepo).** Jangan dipisah repo, nanti pusing urus database yang sama.

**Strategi Coding:**
1.  **Frontend (Vite / React SPA):**
    *   Buat folder `app/(admin)/dashboard` -> Layout Admin (Sidebar, Chart, dll).
    *   Buat folder `app/(public)/portal` -> Layout Hotspot (Polos, Tombol "Login with Google", Keren & Ringan).
    *   **Middleware:** Cek IP atau Cek Route. Jika akses `/admin` bukan dari IP lokal/VPN, tolak.

2.  **Backend (FastAPI):**
    *   API `/api/v1/admin/...` -> Butuh Token Superuser.
    *   API `/api/v1/auth/google` -> Boleh Public (untuk callback Login).

---

## 4. Best Practice Deployment (Production)
Install di **`/opt/campus-nms`** atau **`/home/deploy/campus-nms`**.

**Config Nginx Block (Contoh):**

```nginx
# 1. ADMIN (Hanya bisa diakses dari IP Tertentu / VPN)
server {
    server_name nms.kampus.ac.id;
    allow 192.168.10.0/24; # IP Ruang IT
    deny all;              # Tolak Publik
    
    location / {
        proxy_pass http://127.0.0.1:3000; # Ke Vite / React SPA
    }
}

# 2. PORTAL (Bisa diakses Publik / User Wifi)
server {
    server_name wifi.kampus.ac.id;
    allow all; # Boleh semua orang
    
    location / {
        # Arahkan spesifik ke halaman portal saja
        rewrite ^/$ /portal break; 
        proxy_pass http://127.0.0.1:3000;
    }
}
```

Dengan cara ini, satu aplikasi Docker melayani dua tujuan dengan aman.
