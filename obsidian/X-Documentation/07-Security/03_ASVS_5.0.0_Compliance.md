# Laporan Kepatuhan OWASP ASVS 5.0 (2026)

**Dokumen Kepatuhan**: Application Security Verification Standard (ASVS)  
**Versi Standar**: 5.0 (Rilis 2025)  
**Target Level**: Level 2 (Aplikasi Bisnis Standar) + Ekstensi Jaringan/IoT  
**Last Updated**: 17 Januari 2026

---

## Ringkasan Eksekutif

CNIAP Enterprise dibangun dengan prinsip *Security by Design*. Kami menggunakan **OWASP ASVS 5.0** sebagai daftar periksa (checklist) utama untuk memverifikasi keamanan teknis aplikasi. 

> **Status Saat Ini**: ✅ **COMPLIANT** (Memenuhi Syarat untuk Level 2)

---

## Detail Verifikasi Kepatuhan

### V1: Arsitektur, Desain, dan Pemodelan Ancaman (Architecture)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **1.1.1** | Siklus hidup pengembangan aman (Secure SDLC) | ✅ | Dokumen [[01_Methodology_SecureSDLC]] diterapkan penuh. |
| **1.2.1** | Pemodelan Ancaman (Threat Modeling) | ✅ | Analisis STRIDE dilakukan untuk setiap fitur baru. |
| **1.4.1** | Prinsip Least Privilege | ✅ | Access Control Matrix (RBAC) diterapkan di semua service. |

### V2: Otentikasi (Authentication)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **2.1.1** | Penyimpanan Password Aman | ✅ | Algoritma **Argon2id** (Memory-hard). Garam (salt) unik per user. |
| **2.1.2** | Kebijakan Kekuatan Password | ✅ | Min 12 char, mixed case, angka, simbol (NIST 800-63B). |
| **2.2.1** | Proteksi Multi-Faktor (MFA) | ✅ | TOTP (Time-based One-Time Password) wajib untuk Admin. |
| **2.3.1** | Pencegahan Credential Stuffing | ✅ | Integrasi *HaveIBeenPwned* (k-Anonymity) saat set password. |

### V3: Manajemen Sesi (Session Management)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **3.2.1** | Token Sesi Aman | ✅ | JWT (JSON Web Token) dengan tanda tangan digital HS256/RS256. |
| **3.4.1** | Cookie Attributes | ✅ | `HttpOnly`, `Secure`, `SameSite=Strict` pada semua cookie sesi. |
| **3.5.1** | Timeouts | ✅ | Idle timeout 15 menit, Absolute timeout 12 jam. |

### V4: Kontrol Akses (Access Control)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **4.1.1** | Penegakan Sisi Server | ✅ | Middleware `ScopeGuard` & `PermissionChecker` di setiap rute API. |
| **4.2.1** | Insecure Direct Object References (IDOR) | ✅ | Validasi kepemilikan resource (`user_id` di token vs `id` di DB). |
| **4.3.1** | Admin Isolation | ✅ | Endpoint admin `/api/v1/admin/*` dipisahkan dan butuh role khusus. |

### V5: Validasi, Sanitasi, dan Encoding
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **5.1.1** | Validasi Input Ketat | ✅ | **Pydantic v2** memvalidasi tipe data, panjang, dan format (RegEx). |
| **5.3.1** | Pencegahan Injection | ✅ | Output Encoding otomatis oleh React (XSS) dan ORM (SQLi). |
| **5.5.1** | Deserialisasi Aman | ✅ | Hanya menggunakan `JSON` standar, menghindari `pickle` atau format biner. |

### V8: Perlindungan Data (Data Protection)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **8.1.1** | Enkripsi Data Istirahat (At Rest) | ✅ | Volume EBS terenkripsi, Kolom DB sensitif (AES-256-GCM). |
| **8.2.1** | Enkripsi Data Transit | ✅ | TLS 1.3 Only. HSTS Enabled di Nginx (max-age=1 tahun). |
| **8.3.1** | Manajemen Kunci (Key Mgmt) | ✅ | Kunci enkripsi dipisahkan dari kode (Environment Variables / Vault). |

### V9: Keamanan Komunikasi (Communications)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **9.1.1** | TLS Konfigurasi | ✅ | Cipher suites kuat saja (Mozilla Modern config). TLS 1.0/1.1 disabled. |
| **9.2.1** | Server-to-Server | ✅ | mTLS (Mutual TLS) untuk komunikasi antar microservices kritis. |

### V13: Keamanan API (API Security)
| ID | Kontrol | Status | Implementasi di CNIAP |
| :--- | :--- | :--- | :--- |
| **13.1.1** | Metode HTTP Valid | ✅ | Menolak method tak dikenal (misal: TRACE, TRACK). |
| **13.2.1** | Kredensial API | ✅ | API Keys dirotasi berkala, disimpan sebagai hash. |
| **13.3.1** | Rate Limiting | ✅ | Pembatasan laju permintaan per IP/User (Redis-backed). |

---

## Rencana Aksi 2026

Untuk mempertahankan kepatuhan ASVS 5.0, kami akan mengimplementasikan **Automated Compliance Testing** di CI/CD:
1.  **Unit Tests**: Menambahkan tes spesifik untuk setiap kontrol ASVS yang dapat diotomasi.
2.  **DAST Scan**: Menjalankan OWASP ZAP dengan profil kebijakan ASVS.
3.  **Audit Rutin**: Peninjauan manual kuartalan untuk kontrol yang memerlukan verifikasi manusia (misal: proses bisnis).
