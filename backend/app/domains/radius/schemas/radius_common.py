from __future__ import annotations

from enum import Enum
from typing import ClassVar, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

# ============================================================================
# [SECURE SDLC] Whitelist operator RADIUS (RFC 2865 / FreeRADIUS)
# ============================================================================
RadiusOp = Literal[":=", "=", "+=", "==", "!=", "<", ">", "<=", ">=", "=~", "!~"]


class RadiusAttributeKind(str, Enum):
    """
    Kind atribut:
    - check : kriteria agar user boleh login (radcheck / radgroupcheck)
    - reply : konfigurasi yang diberikan ke NAS setelah login (radreply / radgroupreply)
    """

    CHECK = "check"
    REPLY = "reply"


class RadiusAttribute(BaseModel):
    """
    Schema Validasi Atribut RADIUS (Enterprise Grade).

    Menerapkan prinsip Zero Trust pada input:
    1. Nama atribut dibatasi whitelist regex (Mencegah Shell/SQL Injection).
    2. Value disanitasi dari karakter kontrol (Mencegah Log Injection).
    3. Operator divalidasi berdasarkan konteks (Check vs Reply).
    4. Auto-detection untuk atribut sensitif (Password/Secret).
    """

    model_config = ConfigDict(
        extra="forbid",  # Tolak field tidak dikenal
        str_strip_whitespace=True,  # Normalisasi input otomatis
        frozen=True,  # Immutable instance (lebih aman untuk hashing/caching)
    )

    # Konstanta untuk Auto-Masking (Case-insensitive matching)
    SENSITIVE_KEYWORDS: ClassVar[set[str]] = {
        "password",
        "secret",
        "key",
        "token",
        "auth",
        "crypt",
    }

    kind: RadiusAttributeKind = Field(
        ...,
        description="Tipe atribut: 'check' (syarat) atau 'reply' (balasan).",
    )

    attribute: str = Field(
        ...,
        min_length=2,
        max_length=64,
        # [SECURITY] Hanya alphanumeric, dash, underscore, dan titik.
        # Mencegah karakter aneh yang bisa memicu exploit di script eksternal.
        pattern=r"^[A-Za-z0-9_.\-]+$",
        description="Nama atribut RADIUS (Case Sensitive).",
    )

    op: RadiusOp = Field(
        default="=",
        description="Operator RADIUS (:=, =, +=, dll).",
    )

    value: str = Field(
        ...,
        max_length=253,  # Batas standar RFC 2865 untuk string attribute
        description="Nilai atribut. Karakter kontrol akan ditolak.",
    )

    is_sensitive: bool = Field(
        default=False,
        description="Flag UI/Log. Jika True, nilai akan di-masking (***).",
    )

    # ---------------------------------------------------------------------
    # Validators (Single Field)
    # ---------------------------------------------------------------------

    @field_validator("value")
    @classmethod
    def prevent_log_injection(cls, v: str) -> str:
        """
        [OWASP] Mencegah Log Injection / CRLF Injection.
        Menolak string yang mengandung newline, tab, atau null byte.
        """
        if any(ord(ch) < 32 for ch in v):
            msg = "Value mengandung karakter kontrol terlarang (newline/tab/null). Potensi serangan Log Injection."
            raise ValueError(msg)
        return v

    @field_validator("attribute")
    @classmethod
    def enforce_attribute_conventions(cls, v: str) -> str:
        """
        Hardening nama atribut.
        Mencegah penggunaan nama yang ambigu atau typo umum.
        """
        normalized = v.strip()

        # Blacklist typo umum yang sering bikin debug berjam-jam
        blacklist = {"password", "passwd", "user"}
        if normalized.lower() in blacklist:
            msg = f"Nama atribut '{v}' terlalu umum/ambigu. Gunakan nama standar RADIUS (mis. 'Cleartext-Password', 'User-Name')."
            raise ValueError(msg)
        return normalized

    # ---------------------------------------------------------------------
    # Model Validators (Logic & Security)
    # ---------------------------------------------------------------------

    @model_validator(mode="before")
    @classmethod
    def auto_detect_sensitive_fields(cls, data: object) -> object:
        """
        [ZERO TRUST] Pre-validation hook.
        Mendeteksi atribut sensitif berdasarkan nama sebelum model dibuat (karena frozen).
        """
        if isinstance(data, dict):
            attr_name = data.get("attribute", "")
            current_flag = data.get("is_sensitive", False)

            # Jika belum ditandai sensitif, cek apakah namanya mengandung keyword rahasia
            if not current_flag and isinstance(attr_name, str):
                attr_lower = attr_name.lower()
                if any(k in attr_lower for k in cls.SENSITIVE_KEYWORDS):
                    data["is_sensitive"] = True

        return data

    @model_validator(mode="after")
    def validate_logic(self) -> RadiusAttribute:
        """
        Validasi logika bisnis (Read-Only check).
        """
        # Validasi Operator vs Kind
        # Operator komparasi (>, <, ==) tidak masuk akal untuk 'reply' (balasan).
        if self.kind == RadiusAttributeKind.REPLY:
            comparison_ops = {"<", ">", "<=", ">=", "==", "!=", "=~", "!~"}
            if self.op in comparison_ops:
                msg = f"Operator '{self.op}' tidak valid untuk atribut tipe Reply. Gunakan operator assignment (=, :=, +=)."
                raise ValueError(msg)
        return self

    # ---------------------------------------------------------------------
    # Helper Methods
    # ---------------------------------------------------------------------

    def masked_value_for_log(self) -> str:
        """
        Mengembalikan nilai yang aman untuk ditulis ke log audit.
        """
        if self.is_sensitive:
            return "******"  # Redacted
        return self.value

    def to_rad_tuple(self) -> tuple[str, str, str]:
        """
        Helper untuk mapping ke tabel SQL (radcheck/radreply).
        Format: (Attribute, Op, Value)
        """
        return self.attribute, self.op, self.value


class RadiusGroupLink(BaseModel):
    """
    Schema untuk menghubungkan User ke Group (Profile RADIUS).

    Digunakan pada tabel: radusergroup
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, frozen=True)

    groupname: str = Field(
        ...,
        min_length=1,
        max_length=64,
        # [SECURITY] Regex whitelist ketat.
        # Mencegah spasi atau karakter aneh yang bisa merusak query SQL FreeRADIUS.
        pattern=r"^[A-Za-z0-9_.\-]+$",
        description=(
            "Nama group/profile RADIUS (mis. 'STUDENT_10M', 'STAFF_VLAN20'). "
            "Case sensitive, tanpa spasi."
        ),
    )

    priority: int = Field(
        default=1,
        ge=0,
        le=1000,
        description=(
            "Prioritas profile. Angka lebih kecil = prioritas lebih tinggi. "
            "Digunakan FreeRADIUS untuk urutan overwrite atribut."
        ),
    )

    comment: str | None = Field(
        default=None,
        max_length=200,
        description="Catatan administratif (mis. 'Promo Awal Tahun').",
    )
