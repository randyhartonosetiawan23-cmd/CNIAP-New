# Thesis Outline (Struktur Skripsi)

## Bab 1: Pendahuluan
- **1.1 Latar Belakang**: Tantangan pengelolaan jaringan kampus modern (BYOD, Cyber Threats).
- **1.2 Rumusan Masalah**: Bagaimana membangun NMS yang tidak hanya monitoring, tapi juga enforcing policy & billing secara secure?
- **1.3 Tujuan**: Membangun CNIAP Enterprise dengan prinsip Secure SDLC.
- **1.4 Batasan Masalah**: Fokus pada WiFi, RADIUS, dan Web Admin (Tidak sampai Layer 1 cabling).

## Bab 2: Tinjauan Pustaka
- **2.1 Network Management System**: Konsep FCAPS (Fault, Config, Accounting, Performance, Security).
- **2.2 AAA Protocol**: Deep dive RADIUS (RFC 2865, 2866).
- **2.3 Zero Trust Architecture**: NIST SP 800-207.
- **2.4 Secure SDLC**: OWASP ASVS & Integration di Pipeline.

## Bab 3: Analisis & Perancangan
- **3.1 Analisis Kebutuhan**:
    - Fungsional: [[02-Architecture/Use_Case_Diagrams|Use Case Diagram]].
    - Non-Fungsional: [[03-Security/ASVS_Mapping|ASVS Security Requirements]].
- **3.2 Perancangan Sistem**:
    - Arsitektur: [[02-Architecture/Context_Diagrams|C4 Context]].
    - Database: [[02-Architecture/Database_Schema|ERD]].
    - Network: [[02-Architecture/Network_Topology|Topology]].
- **3.3 Perancangan Security**:
    - Threat Model: [[03-Security/Threat_Model_Data_Flow|Data Flow Diagram]].

## Bab 4: Implementasi & Pengujian
- **4.1 Implementasi Backend**: [[04-Backend/Backend_Patterns|Python/FastAPI Patterns]].
- **4.2 Implementasi Engine**: [[07-Reference/Technologies/rust_engine_internals|Rust Packet Processing]].
- **4.3 Pengujian**:
    - Functional Testing.
    - Security Testing (Zap/Bandit).
    - Performance Testing (Radius Bench).

## Bab 5: Penutup
- **5.1 Kesimpulan**.
- **5.2 Saran**.
