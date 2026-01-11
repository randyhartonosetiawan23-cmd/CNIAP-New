# Panduan Install WSL Ubuntu di Drive Lain (Custom Location)

## 1. Kali vs Ubuntu: Pilih Mana?
Untuk project **Campus Network Management System**, saya sangat menyarankan **Ubuntu (22.04 atau 24.04)** daripada Kali Linux.

| Fitur | Kali Linux | Ubuntu (Recommended) |
| :--- | :--- | :--- |
| **Fokus** | Penetration Testing & Hacking | Web & App Development |
| **User** | Default `root` (risiko permission kacau) | Default `user` (aman, mirip VPS Production) |
| **Paket** | Bleeding edge (sering update, kadang tidak stabil) | Stable & Long Term Support (LTS) |
| **Docker** | Support, tapi kadang butuh tweak manual | **First-class citizen** di Docker Desktop |

**Kesimpulan:** Gunakan Ubuntu untuk development agar environment Anda stabil dan sama dengan server production. Simpan Kali hanya jika Anda perlu melakukan penetration test ke aplikasi Anda nanti.

---

## 2. Cara Install Ubuntu di Drive D: (atau lainnya)
Secara default, WSL menginstall di `C:`. Jika `C:` penuh, ikuti langkah ini untuk install di drive lain (misal `D:\WSL\Ubuntu`).

### Langkah 1: Download Image Ubuntu
Jangan install dari Microsoft Store. Download file **rootfs** manual dari server cloud Ubuntu.
*   **Link Download (Ubuntu 22.04 LTS):**
    [ubuntu-22.04-server-cloudimg-amd64-wsl.rootfs.tar.gz](https://cloud-images.ubuntu.com/wsl/releases/22.04/current/ubuntu-22.04-server-cloudimg-amd64-wsl.rootfs.tar.gz)
    *(Sekitar 500MB)*

### Langkah 2: Siapkan Folder
Buat folder di drive tujuan Anda lewat Windows Explorer atau PowerShell.
Contoh: `D:\WSL\Ubuntu`

### Langkah 3: Import ke WSL
Buka **PowerShell (Run as Administrator)** dan jalankan perintah ini:

```powershell
# Format: wsl --import <NamaDistro> <LokasiInstall> <LokasiFileDownload>

wsl --import Ubuntu-Custom D:\WSL\Ubuntu "C:\Users\Shin\Downloads\ubuntu-22.04-server-cloudimg-amd64-wsl.rootfs.tar.gz"
```
*(Ganti path file download sesuai lokasi file Anda)*

### Langkah 4: Setup User Default (PENTING)
Hasil import di atas akan login sebagai `root`. Ini tidak baik untuk development. Kita perlu buat user biasa.

1.  Masuk ke WSL baru Anda:
    ```powershell
    wsl -d Ubuntu-Custom
    ```
2.  Di dalam terminal WSL (yang masih root), buat user baru (ganti `shin` dengan nama Anda):
    ```bash
    useradd -m -G sudo -s /bin/bash shin
    passwd shin
    # (Masukkan password untuk user baru)
    ```
3.  Set user tersebut sebagai default.
    Keluar dulu dengan `exit`. Lalu di PowerShell Windows, buat file konfigurasi agar WSL otomatis masuk sebagai user `shin`.
    
    Jalankan perintah ini di PowerShell:
    ```powershell
    Function Set-Default-User {
        param (
            [string]$DistroName,
            [string]$UserName
        )
        $confPath = "\\wsl$\$DistroName\etc\wsl.conf"
        $content = "[user]`ndefault=$UserName"
        Set-Content -Path $confPath -Value $content
        wsl -t $DistroName
        Write-Host "User default diubah ke $UserName. Silakan buka WSL lagi."
    }

    Set-Default-User -DistroName "Ubuntu-Custom" -UserName "shin"
    ```

### Langkah 5: Selesai
Sekarang buka WSL Anda:
```powershell
wsl -d Ubuntu-Custom
```
Anda sudah berada di `D:\WSL\Ubuntu` dengan user biasa. Docker Desktop juga akan mendeteksi distro baru ini (Anda tinggal aktifkan toggle-nya di Settings > Resources > WSL Integration).
