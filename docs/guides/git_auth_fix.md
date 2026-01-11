# Fix: GitHub Auth & Permission Warning

## 🚨 STOP! Jangan Pakai `sudo` & `/var/www`
Anda sedang mencoba clone di `/var/www/nms/public` menggunakan `sudo`.
**Ini akan bikin masalah besar nanti:**
1.  VS Code tidak bisa save file (permission denied).
2.  File project jadi milik `root`, bukan user Anda (`shin`).
3.  Ribet harus `sudo` terus.

**Solusi:**
Pindah ke folder **Home** user Anda saja (Linux native).
```bash
cd ~
mkdir -p dev
cd dev
```
*(Lokasi ini tetap ada di Drive D karena Anda install WSL di D, tapi hak aksesnya milik user Anda, aman!)*

---

## 🔑 Fix: Invalid Username/Password
GitHub sudah **menghapus** login password untuk Git sejak 2021. Anda harus pakai **Personal Access Token (PAT)**.

### Cara Buat Token:
1.  Buka Browser di Windows: [github.com/settings/tokens](https://github.com/settings/tokens)
2.  Klik **"Generate new token (classic)"**.
3.  **Note:** "WSL Access"
4.  **Expiration:** No expiration (atau 30 hari)
5.  **Scopes (Centang ini):**
    *   [x] `repo` (Full control of private repositories)
    *   [x] `workflow`
6.  Klik **Generate Token**.
7.  **COPY** kode token yang muncul (mulai dengan `ghp_...`). Anda tidak akan bisa melihatnya lagi.

### Cara Pakai Token:
Ulangi perintah git clone, tapi saat diminta **Password**, **PASTE TOKEN TADI**.

```bash
# 1. Pastikan di folder home
cd ~/dev

# 2. Clone (tanpa sudo)
git clone https://github.com/randyhartonosetiawan23-cmd/Campus-Network-Management-System.git campus-nms

# 3. Masukkan Username: randyhartonosetiawan23-cmd
# 4. Masukkan Password: [PASTE TOKEN ghp_... ANDA]
```
*(Ingat: Saat paste password di terminal Linux, teks tidak akan muncul/bergerak. Itu normal. Langsung Enter saja)*

### Opsi Alternatif (Lebih Canggih):
Simpan token selamanya agar tidak tanya-tanya lagi:
```bash
git config --global credential.helper store
```
(Lalu login sekali, besok-besok otomatis ingat).
