# Referensi Mesin Kebijakan & RBAC (Policy Engine)

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Paradigma**: Hierarchical RBAC + Attribute-Based Access Control (ABAC)
> **Komponen Utama**: `ScopeGuard` (Python), `Opa` (Opsional/Future)

Dokumen ini menjabarkan arsitektur keamanan otorisasi CNIAP, mulai dari model data, logika pewarisan peran, hingga implementasi kode tingkat lanjut.

---

## 1. Model Otorisasi Hibrida

CNIAP tidak hanya menggunakan RBAC datar, tetapi menggabungkannya dengan hierarki dan atribut kontekstual.

### 1.1 Hierarki Peran (Role Hierarchy)
Peran memiliki level yang menentukan pewarisan hak akses implisit.
*   **Level 0 (Root)**: SuperAdmin. Memiliki semua akses tanpa pengecekan.
*   **Level 10-40**: Administrator Area (Network, Billing).
*   **Level 50**: Operator / Staff.
*   **Level 100**: End-User / Viewer.

**Logika**: Jika Role A memiliki `level=10` dan Role B memiliki `level=50`, maka Role A secara implisit bisa melakukan override terhadap resource milik Role B (tergantung implementasi `ScopeGuard`).

### 1.2 Atribut Dinamis (ABAC)
Selain peran, keputusan akses juga dipengaruhi oleh:
*   **Kepemilikan (Ownership)**: "Apakah resource ini milik saya?"
*   **Lokasi (Location)**: "Apakah akses dilakukan dari subnet kampus?"
*   **Waktu (Time)**: "Apakah ini jam kerja operasional?"

---

## 2. Skema Database & Permission

### 2.1 Struktur Tabel `permissions` yang Granular
Kami menggunakan format `resource:action:scope` (opsional scope).

```sql
-- roles table
CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    level INT NOT NULL DEFAULT 100, -- Semakin kecil semakin tinggi
    is_system BOOLEAN DEFAULT FALSE -- Role bawaan tidak bisa dihapus
);

-- permissions table
CREATE TABLE permissions (
    id SERIAL PRIMARY KEY,
    code VARCHAR(100) UNIQUE NOT NULL, -- e.g., "device:reboot"
    description TEXT
);

-- Role inheritance (Opsional, untuk sistem sangat kompleks)
-- table role_inheritance (parent_id, child_id)
```

---

## 3. Implementasi `ScopeGuard` (The Enforcer)

`ScopeGuard` adalah utility sentral yang memvalidasi akses berdasarkan konteks objek, bukan hanya peran statis user.

### 3.1 Kode Sumber `ScopeGuard`
```python
from fastapi import HTTPException, status
from app.domains.identity.models import User

class ScopeGuard:
    """
    Penegak kebijakan akses berbasis atribut dan kepemilikan.
    Digunakan SETELAH pengecekan RBAC standar (Dependency Injection).
    """

    @staticmethod
    def check_ownership(
        user: User, 
        resource_owner_id: int, 
        bypass_role_level: int = 10
    ):
        """
        Memastikan user adalah pemilik resource, ATAU memiliki peran admin 
        dengan level <= bypass_role_level.
        """
        # 1. Cek Kepemilikan Langsung
        if user.id == resource_owner_id:
            return  # ✅ Akses Diberikan

        # 2. Cek Role Bypass (Admin Override)
        # Mengambil level peran tertinggi (angka terkecil) yang dimiliki user
        user_highest_level = min(role.level for role in user.roles) if user.roles else 100
        
        if user_highest_level <= bypass_role_level:
            return  # ✅ Akses Diberikan sebagai Admin

        # 3. Deny
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak: Anda bukan pemilik resource ini."
        )

    @staticmethod
    def check_subnet_access(user_ip: str, allowed_subnets: list[str]):
        """validasi akses berdasarkan IP origin (untuk fitur sensitif)"""
        # Logika cidr match...
        pass
```

### 3.2 Penggunaan di Service Layer
```python
async def update_voucher(self, voucher_id: int, user: User, new_data: dict):
    voucher = await self.repo.get(voucher_id)
    if not voucher:
        raise NotFound()

    # RBAC check sudah dilakukan di Router/API level (Depends)
    # Sekarang cek ownership: Hanya pembuat voucher atau BillingAdmin yang bisa edit
    ScopeGuard.check_ownership(user, voucher.created_by_id, bypass_role_level=20)
    
    # ... proses update
```

---

## 4. Policy-as-Code (Open Policy Agent - Future)

Untuk kebutuhan yang sangat dinamis (misal: aturan bisnis "Voucher hanya bisa dibuat jika kuota bulanan belum habis"), kita mempersiapkan integrasi OPA.

### Contoh Rego Policy (Konseptual)
```rego
package cniap.authz

default allow = false

allow {
    input.method == "POST"
    input.path == ["vouchers"]
    input.user.role == "reseller"
    input.user.balance >= 10000
}
```

---

## 5. Audit Log Otorisasi

Setiap keputusan `DENY` oleh RBAC atau ScopeGuard WAJIB dicatat di audit log dengan status `ACCESS_DENIED`.

```python
# Di dalam Exception Handler 403
await audit_logger.log(
    action="access_attempt",
    status="denied",
    resource_type="voucher",
    details={"reason": "ownership_check_failed", "user_id": user.id}
)
```

---

## 6. Referensi Eksternal

*   [NIST Role-Based Access Control](https://csrc.nist.gov/projects/role-based-access-control)
*   [ABAC Definition](https://www.axiomatics.com/attribute-based-access-control/)
*   [FastAPI Security Dependencies](https://fastapi.tiangolo.com/tutorial/security/)
