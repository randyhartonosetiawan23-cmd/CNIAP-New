# Referensi Manajemen Rahasia, Audit & Kepatuhan (Secrets, Audit & Compliance)

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Standar**: ISO 27001, OWASP ASVS 5.0, NIST SP 800-53
> **Alat Secret Management**: Docker Secrets (Dasar) | HashiCorp Vault (Enterprise)

Dokumen ini adalah panduan definitif untuk mengelola data sensitif, memastikan jejak audit yang tidak dapat dirusak, dan membuktikan kepatuhan terhadap standar keamanan global.

---

## 1. Manajemen Rahasia (Secrets Management)

### 1.1 Hierarki Metode Penyimpanan
Pilih metode berdasarkan tingkat sensitivitas dan lingkungan.

| Tingkat | Lingkungan | Metode | Contoh Secret |
| :--- | :--- | :--- | :--- |
| **1 (Dev)** | Lokal | File `.env` (Git Ignored) | `DEBUG=true` |
| **2 (CI)** | GitHub Actions | GitHub Secrets / Vars | Token API, Credentials |
| **3 (Staging)** | Docker | Docker Secrets (file mount) | DB Password |
| **4 (Prod)** | Kubernetes/VM | HashiCorp Vault | JWT Signing Key, TLS Certs |

### 1.2 Integrasi HashiCorp Vault (Enterprise Path)
Vault menyediakan pengelolaan secret dinamis, rotasi otomatis, dan audit trail terpusat.

**Arsitektur Integrasi:**
```
┌─────────────┐      ┌─────────────────┐      ┌───────────┐
│  Backend    │ ---> │  Vault Agent    │ ---> │   Vault   │
│  (FastAPI)  │<---  │ (Sidecar/Init)  │ <--- │  Server   │
└─────────────┘      └─────────────────┘      └───────────┘
       │
       └── Membaca secret dari file yang di-render oleh Vault Agent
```

**Contoh Konfigurasi Vault Agent:**
```hcl
# vault-agent-config.hcl
auto_auth {
  method "kubernetes" {
    mount_path = "auth/kubernetes"
    config = {
      role = "cniap-backend"
    }
  }
}

template {
  source      = "/etc/vault-templates/secrets.ctmpl"
  destination = "/vault/secrets/app.env"
}
```

---

## 2. Rotasi Kunci & Sertifikat

### 2.1 Kebijakan Rotasi Wajib

| Jenis Secret | Frekuensi | Prosedur | PIC |
| :--- | :--- | :--- | :--- |
| **JWT Signing Key** | 90 Hari | Gunakan `kid` header untuk transisi mulus | Security Team |
| **Database Password** | 180 Hari | Update di Vault -> Restart services | DevOps |
| **TLS Certificates** | Sebelum Expired (Let's Encrypt = 90 hari) | `certbot renew` + Nginx reload | DevOps |
| **API Keys (3rd Party)** | 365 Hari atau saat dicurigai bocor | Regenerate di panel vendor | Security Team |

### 2.2 Prosedur Rotasi JWT Key
1.  Generate kunci baru dengan `kid` unik (misal: `key-2026-Q2`).
2.  Deploy kunci baru ke semua services. Simpan kunci lama untuk verifikasi token yang masih valid.
3.  Setelah semua token lama kadaluwarsa (sesuai exp claim), hapus kunci lama.

---

## 3. Audit Logging: Log Tidak Dapat Dirusak

### 3.1 Prinsip Tamper-Proof Logging
1.  **Append-Only**: Tidak boleh ada operasi `UPDATE` atau `DELETE` pada tabel audit.
2.  **Hashing Chain**: Setiap entry log menyimpan hash dari entry sebelumnya (seperti blockchain sederhana).
3.  **Segregasi Write/Read**: Akun database yang digunakan aplikasi hanya punya hak `INSERT` dan `SELECT`.

### 3.2 Skema Tabel `audit_logs`
```sql
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Aktor
    actor_id INT REFERENCES users(id) ON DELETE SET NULL,
    actor_ip INET,
    actor_user_agent TEXT,
    
    -- Aksi
    action VARCHAR(100) NOT NULL, -- e.g., 'user.create'
    resource_type VARCHAR(100),
    resource_id VARCHAR(100),
    status VARCHAR(20) NOT NULL CHECK (status IN ('success', 'failure', 'denied')),
    
    -- Detail & Chaining
    details JSONB,
    correlation_id UUID,
    previous_hash CHAR(64), -- SHA-256 dari row sebelumnya
    row_hash CHAR(64) NOT NULL -- SHA-256 dari row ini sendiri
);

-- Aturan untuk mencegah modifikasi (Append-Only)
REVOKE UPDATE, DELETE ON audit_logs FROM app_user;

-- Index untuk query forensik
CREATE INDEX idx_audit_actor ON audit_logs(actor_id);
CREATE INDEX idx_audit_action ON audit_logs(action);
CREATE INDEX idx_audit_time ON audit_logs(timestamp);
```

### 3.3 Implementasi Hashing Chain (Python)
```python
import hashlib
import json

def compute_row_hash(row_data: dict, previous_hash: str | None) -> str:
    """Menghitung hash SHA-256 dari data row + hash sebelumnya."""
    payload = json.dumps(row_data, sort_keys=True, default=str)
    combined = f"{previous_hash or ''}{payload}"
    return hashlib.sha256(combined.encode()).hexdigest()
```

---

## 4. Pemetaan Kepatuhan (Compliance Mapping)

### ISO 27001:2022
| Kontrol | Deskripsi | Implementasi CNIAP |
| :--- | :--- | :--- |
| A.5.15 | Access Control | RBAC, ScopeGuard, Least Privilege |
| A.8.5 | Secure Authentication | Argon2id, MFA (Future), JWT Rotation |
| A.8.15 | Logging | Tabel `audit_logs` dengan chain hashing |

### OWASP ASVS 5.0 (Target: Level 2)
| Kategori | Status | Catatan |
| :--- | :--- | :--- |
| V1: Architecture | ✅ | Clean Architecture, DDD |
| V2: Authentication | ✅ | Secure password policy, account lockout |
| V3: Session | ✅ | JWT dengan exp, HttpOnly cookies |
| V4: Access Control | ✅ | RBAC + ABAC via ScopeGuard |
| V7: Cryptography | ✅ | TLS 1.3, Argon2id |
| V8: Data Protection | ✅ | GDPR-aware PII handling |
| V13: API Security | ✅ | Rate Limiting, Input Validation |

---

## 5. Referensi Eksternal

*   [HashiCorp Vault Documentation](https://developer.hashicorp.com/vault/docs)
*   [OWASP Application Security Verification Standard](https://owasp.org/www-project-application-security-verification-standard/)
*   [NIST Cybersecurity Framework](https://www.nist.gov/cyberframework)
