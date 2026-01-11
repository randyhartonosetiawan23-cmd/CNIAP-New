# 2. Threat Model (Analisis STRIDE)

Dokumentasi formal threat modeling menggunakan metodologi **Microsoft STRIDE** yang direkomendasikan oleh **OWASP Threat Dragon**.

---

## 2.1 Ikhtisar Threat Modeling (Threat Modeling Overview)

### Apa itu Threat Modeling?

Proses **identifikasi, analisis, dan mitigasi** ancaman keamanan **SEBELUM** sistem dibangun atau di-deploy.

### Mengapa STRIDE?

| Model | Kepanjangan | Fokus |
|-------|-------------|-------|
| STRIDE | Spoofing, Tampering, Repudiation, Info Disclosure, DoS, Elevation | Kategori ancaman |
| DREAD | Damage, Reproducibility, Exploitability, Affected Users, Discoverability | Penilaian risiko (Risk scoring) |

CNIAP menggunakan **STRIDE untuk identifikasi** dan **DREAD untuk prioritas**.

---

## 2.2 Konteks Sistem (DFD Level 0)

Data Flow Diagram menunjukkan batas kepercayaan (trust boundaries) sistem.

```mermaid
graph TB
    subgraph "External Actors"
        Student[👨‍🎓 Student]
        Admin[👨‍💼 Administrator]
        Device[📱 Network Device]
    end
    
    subgraph "TRUST BOUNDARY: Internet"
        direction TB
    end
    
    subgraph "TRUST BOUNDARY: DMZ"
        WAF[🛡️ WAF/Nginx]
        Frontend[⚛️ Frontend]
    end
    
    subgraph "TRUST BOUNDARY: Application"
        Backend[🐍 Backend API]
        GoEngine[🔵 Go Engine]
        RustEngine[🦀 Rust Engine]
    end
    
    subgraph "TRUST BOUNDARY: Data (Highest Security)"
        DB[(🗄️ PostgreSQL)]
        Redis[(⚡ Redis)]
        RabbitMQ[(🐰 RabbitMQ)]
    end
    
    subgraph "External Systems"
        Zabbix[📊 Zabbix]
        Router[🌐 Mikrotik/Cisco]
    end
    
    Student -->|HTTPS| WAF
    Admin -->|HTTPS| WAF
    WAF --> Frontend
    WAF --> Backend
    Backend --> DB
    Backend --> Redis
    Backend --> RabbitMQ
    GoEngine --> RabbitMQ
    GoEngine -->|RADIUS CoA| Router
    RustEngine -->|NetFlow UDP| Device
    RustEngine --> DB
    Backend -->|JSON-RPC| Zabbix
```

---

## 2.3 Matriks Analisis STRIDE

### S - Spoofing (Pemalsuan Identitas)

| ID Ancaman | Ancaman | Vektor Serangan | Dampak | Mitigasi | Status |
|-----------|--------|---------------|--------|------------|--------|
| S-01 | User impersonation | Stolen JWT token | Akses tidak sah | Token kedaluwarsa (30 menit), Rotasi Refresh token | ✅ |
| S-02 | Admin impersonation | Credential theft | Kontrol sistem penuh | MFA (direncanakan), Kebijakan password kuat | 🟡 Tahap 7 |
| S-03 | NAS spoofing | Fake RADIUS request | Akses jaringan tidak sah | Shared secret per NAS, Whitelist IP | ✅ |
| S-04 | NetFlow source spoofing | Fake UDP packets | Data trafik tercemar | Validasi IP Sumber, HMAC (direncanakan) | 🟡 |

### T - Tampering (Manipulasi Data)

| ID Ancaman | Ancaman | Vektor Serangan | Dampak | Mitigasi | Status |
|-----------|--------|---------------|--------|------------|--------|
| T-01 | SQL Injection | Malformed input | Pencurian/modifikasi data | SQLAlchemy ORM, Pydantic validation | ✅ |
| T-02 | Request modification | MITM attack | Manipulasi data | TLS 1.3 di mana-mana | ✅ |
| T-03 | Config template injection | Malicious template | Kompromi Router | Jinja2 sandboxing, Whitelist Template | ✅ |
| T-04 | JWT tampering | Modified token | Eskalasi hak akses | Verifikasi tanda tangan HS256 | ✅ |

### R - Repudiation (Penolakan Tanggung Jawab)

| ID Ancaman | Ancaman | Vektor Serangan | Dampak | Mitigasi | Status |
|-----------|--------|---------------|--------|------------|--------|
| R-01 | Action denial | Hapus audit log | Tidak ada akuntabilitas | Immutable audit log (INSERT only) | ✅ |
| R-02 | Transaction denial | Klaim voucher tidak dipakai | Kerugian finansial | Log transaksi dengan timestamp | ✅ |
| R-03 | Admin action denial | Sembunyikan perubahan jahat | Penutupan jejak (Cover-up) | Semua aksi admin dicatat dengan User ID | ✅ |

### I - Information Disclosure (Kebocoran Informasi)

| ID Ancaman | Ancaman | Vektor Serangan | Dampak | Mitigasi | Status |
|-----------|--------|---------------|--------|------------|--------|
| I-01 | Password exposure | Database dump | Kompromi akun massal | Hashing Argon2id | ✅ |
| I-02 | Error message leak | Stack trace di respons | Eksposur arsitektur sistem | Pesan error generik di produksi | ✅ |
| I-03 | API enumeration | Sequential IDs | Eksposur daftar pengguna | Primary key UUID | ✅ |
| I-04 | Git secret leak | Kredensial hardcoded | Akses sistem penuh | TruffleHog di CI/CD | ✅ |

### D - Denial of Service (Penolakan Layanan)

| ID Ancaman | Ancaman | Vektor Serangan | Dampak | Mitigasi | Status |
|-----------|--------|---------------|--------|------------|--------|
| D-01 | Login brute force | Percobaan login otomatis | Penyalahgunaan penguncian akun | Rate limiting (100/menit/IP) | ✅ |
| D-02 | API flooding | Request API masif | Layanan tidak tersedia | Rate limiter berbasis Redis | ✅ |
| D-03 | NetFlow flood | Paket UDP masif | Engine overload | Firewall upstream, packet rate limit | 🟡 Infra |
| D-04 | Resource exhaustion | Upload file besar | Memori/disk penuh | Batas ukuran request (10MB) | ✅ |

### E - Elevation of Privilege (Eskalasi Hak Akses)

| ID Ancaman | Ancaman | Vektor Serangan | Dampak | Mitigasi | Status |
|-----------|--------|---------------|--------|------------|--------|
| E-01 | Horizontal escalation | IDOR (akses data user lain) | Pelanggaran privasi | Cek kepemilikan (ownership check) di semua endpoint | ✅ |
| E-02 | Vertical escalation | Student → Admin | Kontrol penuh | RBAC dengan cek izin ketat | ✅ |
| E-03 | Container escape | Kerentanan Docker | Kompromi Host | Container non-root, image minimal | ✅ |

---

## 2.4 Matriks Risiko (DREAD Scoring)

| Ancaman | Damage | Reproducibility | Exploitability | Affected Users | Discoverability | **Total** | **Prioritas** |
|--------|--------|-----------------|----------------|----------------|-----------------|-----------|--------------|
| S-01 (JWT Theft) | 3 | 3 | 2 | 3 | 2 | 13 | 🟡 Medium |
| T-01 (SQLi) | 5 | 4 | 2 | 5 | 3 | 19 | 🔴 Critical |
| I-01 (Password Leak) | 5 | 2 | 1 | 5 | 2 | 15 | 🟠 High |
| D-02 (API Flood) | 3 | 5 | 4 | 4 | 4 | 20 | 🔴 Critical |
| E-02 (Privilege Esc) | 5 | 2 | 2 | 5 | 2 | 16 | 🟠 High |

*Skala: 1 (Rendah) - 5 (Tinggi). Total > 15 = Prioritas Tinggi*

---

## 2.5 Ringkasan Permukaan Serangan (Attack Surface Summary)

```mermaid
pie title Attack Surface Distribution
    "API Endpoints" : 45
    "Authentication" : 25
    "Network (RADIUS/NetFlow)" : 20
    "Infrastructure" : 10
```

### Permukaan Serangan Kritis

| Permukaan | Titik Masuk | Perlindungan |
|---------|--------------|------------|
| **API** | 50+ endpoints | JWT + RBAC + Rate Limit |
| **Login** | POST /login | Argon2 + Lockout + Redis |
| **RADIUS** | UDP 1812/1813 | Shared Secret + NAS Whitelist |
| **NetFlow** | UDP 2055 | Validasi IP Sumber |

---

## 2.6 Penerimaan Risiko Residual (Residual Risk Acceptance)

Risiko yang **diterima** karena mitigasi terlalu mahal atau tidak praktis:

| Risiko | Alasan Penerimaan | Kontrol Kompensasi |
|------|----------------------|---------------------|
| UDP Spoofing (NetFlow) | UDP bersifat connectionless secara desain | Rate limiting, deteksi anomali |
| Insider Threat (DBA) | Dapat mengakses DB secara langsung | Audit log, prinsip hak istimewa terendah (least privilege) |
| Zero-day in Dependencies | Tidak bisa memprediksi kerentanan tak dikenal | Pembaruan rutin, pemantauan |

---

## 2.7 Integrasi Threat Dragon (Masa Depan)

Untuk iterasi model ancaman selanjutnya, CNIAP akan menggunakan **OWASP Threat Dragon**:

```
https://threatdragon.github.io/
```

Output JSON dari Threat Dragon akan di-commit ke:
```
/docs/threat-model/cniap-threat-model.json
```

---

> *"The only truly secure system is one that is powered off."* — Gene Spafford
