# [CRITICAL] Do NOT use '' here.
"""
Billing Models - CNIAP Enterprise v0.9.

Standard: OWASP ASVS V8 (Data Protection) + Double-Entry Accounting Principles.
"""

# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any, List, Optional

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    text,
)
from sqlalchemy import (
    Enum as SaEnum,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel


def utcnow() -> datetime:
    """Helper untuk datetime timezone-aware (UTC)."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class PlanType(StrEnum):
    """Tipe Paket Internet."""

    PREPAID_QUOTA = "prepaid_quota"  # Berbasis Volume
    PREPAID_TIME = "prepaid_time"  # Berbasis Durasi
    POSTPAID = "postpaid"  # Tagihan Bulanan
    UNLIMITED = "unlimited"  # Bypass Limit


class VoucherStatus(StrEnum):
    """Lifecycle Status Voucher."""

    GENERATED = "generated"  # Baru dibuat, belum pernah login
    ACTIVE = "active"  # Sudah login pertama kali
    EXPIRED = "expired"  # Kuota/Waktu habis
    BLOCKED = "blocked"  # Dibekukan manual


# ==============================================================================
# 1. BANDWIDTH & SERVICE PROFILE
# ==============================================================================


class BandwidthProfile(SQLModel, table=True):
    """
    [TEMPLATE] Profil Kecepatan (QoS).
    """

    __tablename__ = "bandwidth_profiles"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(
        index=True,
        unique=True,
        max_length=50,
        description="Unique Profile Name, e.g., 'Gold_10Mbps'",
    )

    # Basic Limits (Must be positive)
    upload_limit_kbps: int = Field(default=512, ge=0, description="Max Upload (kbps)")
    download_limit_kbps: int = Field(
        default=1024,
        ge=0,
        description="Max Download (kbps)",
    )

    # Bursting (Advanced QoS) - Opsional
    allow_burst: bool = Field(default=False)
    burst_upload_kbps: int | None = Field(default=None, ge=0)
    burst_download_kbps: int | None = Field(default=None, ge=0)
    burst_threshold_upload_kbps: int | None = Field(default=None, ge=0)
    burst_threshold_download_kbps: int | None = Field(default=None, ge=0)
    burst_time_seconds: int | None = Field(default=None, ge=0)

    priority: int = Field(
        default=8,
        ge=1,
        le=8,
        description="Prioritas Traffic (1=High, 8=Low).",
    )

    description: str | None = Field(default=None, max_length=255)

    # [ENTERPRISE] Optimistic Locking & Audit
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )
    created_by: str | None = Field(default=None, max_length=64)
    updated_by: str | None = Field(default=None, max_length=64)
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )

    # Relasi
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    plans: Mapped[List["InternetPlan"]] = Relationship(
        back_populates="bandwidth_profile",
        sa_relationship_kwargs={"passive_deletes": False, "lazy": "selectin"},
    )

    def __repr__(self) -> str:
        return (
            f"<BandwidthProfile(name='{self.name}', "
            f"up={self.upload_limit_kbps}, down={self.download_limit_kbps})>"
        )


class InternetPlan(SQLModel, table=True):
    """
    [PRODUCT] Paket Internet yang dijual.
    """

    __tablename__ = "internet_plans"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(
        index=True,
        unique=True,
        max_length=100,
        description="Nama Komersial, misal: 'Voucher Harian 5GB'",
    )
    slug: str = Field(index=True, unique=True, max_length=100)

    type: PlanType = Field(
        default=PlanType.PREPAID_QUOTA,
        sa_column=Column(
            SaEnum(PlanType, native_enum=False),
            nullable=False,
            index=True,
        ),
    )

    # Pricing (Financial Grade Precision)
    price: Decimal = Field(
        default=Decimal("0.00"),
        sa_column=Column(Numeric(10, 2), nullable=False),
        description="Harga jual.",
        ge=0,
    )
    currency: str = Field(default="IDR", max_length=3)

    # --- RADIUS LIMITS ---

    # Volume Limit
    max_total_octets: int | None = Field(
        default=None,
        sa_column=Column(BigInteger),
        description="Total Kuota (Bytes). Null = Unlimited.",
        ge=0,
    )
    max_daily_octets: int | None = Field(
        default=None,
        sa_column=Column(BigInteger),
        description="Batas Harian (Bytes).",
        ge=0,
    )

    # Time Limits
    validity_days: int = Field(
        default=1,
        ge=1,
        description="Masa aktif voucher sejak login pertama (hari).",
    )
    max_session_seconds: int | None = Field(
        default=None,
        ge=0,
        description="Session-Timeout (detik). Kick user setelah durasi ini.",
    )

    simultaneous_use: int = Field(
        default=1,
        ge=1,
        description="Jumlah device login bersamaan.",
    )

    # Relasi ke Profile
    bandwidth_profile_id: int | None = Field(
        default=None,
        sa_column=Column(
            Integer,
            ForeignKey("bandwidth_profiles.id", ondelete="RESTRICT"),
        ),
    )
    # String forward ref
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    bandwidth_profile: Mapped[Optional["BandwidthProfile"]] = Relationship(
        back_populates="plans",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    vouchers: Mapped[List["Voucher"]] = Relationship(
        back_populates="plan",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    is_active: bool = Field(default=True)
    is_deleted: bool = Field(default=False, index=True)

    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )
    created_by: str | None = Field(default=None, max_length=64)
    updated_by: str | None = Field(default=None, max_length=64)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=True,
            onupdate=text("now()"),
        ),
    )


# ==============================================================================
# 2. VOUCHER SYSTEM
# ==============================================================================


class VoucherBatch(SQLModel, table=True):
    """
    [AUDIT] Batch Generasi Voucher.
    """

    __tablename__ = "voucher_batches"

    id: int | None = Field(default=None, primary_key=True)
    batch_code: str = Field(unique=True, index=True, max_length=20)

    plan_id: int = Field(
        sa_column=Column(Integer, ForeignKey("internet_plans.id", ondelete="RESTRICT")),
    )
    quantity: int = Field(default=1, ge=1)

    generated_by: str | None = Field(
        default=None,
        max_length=64,
        description="Username admin saat generate (Snapshot).",
    )

    note: str | None = Field(default=None, max_length=200)

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )

    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    vouchers: Mapped[List["Voucher"]] = Relationship(
        back_populates="batch",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    def __repr__(self) -> str:
        return (
            f"<VoucherBatch(code='{self.batch_code}', "
            f"plan_id={self.plan_id}, qty={self.quantity})>"
        )


class Voucher(SQLModel, table=True):
    """
    [CORE] Entitas Voucher / Tiket Internet.
    """

    __tablename__ = "vouchers"
    __table_args__ = (
        Index("ix_vouchers_plan_status", "plan_id", "status"),
        Index("ix_vouchers_batch_id", "batch_id"),
        Index("ix_vouchers_extra_data", "extra_data", postgresql_using="gin"),
    )

    def __repr__(self) -> str:
        return (
            f"<Voucher(code='{self.code}', "
            f"status={self.status}, plan_id={self.plan_id})>"
        )

    id: int | None = Field(default=None, primary_key=True)

    code: str = Field(
        index=True,
        unique=True,
        max_length=20,
        nullable=False,
        description="Username Login.",
    )
    pin: str | None = Field(
        default=None,
        max_length=20,
        description="Password Login (Opsional).",
        repr=False,
    )

    status: VoucherStatus = Field(
        default=VoucherStatus.GENERATED,
        sa_column=Column(
            SaEnum(VoucherStatus, native_enum=False),
            nullable=False,
            index=True,
        ),
    )

    plan_id: int = Field(
        sa_column=Column(
            Integer,
            ForeignKey("internet_plans.id", ondelete="RESTRICT"),
            nullable=False,
        ),
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    plan: Mapped[Optional["InternetPlan"]] = Relationship(
        back_populates="vouchers",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    batch_id: int | None = Field(
        default=None,
        sa_column=Column(
            Integer,
            ForeignKey("voucher_batches.id", ondelete="SET NULL"),
        ),
    )
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    batch: Mapped[Optional["VoucherBatch"]] = Relationship(
        back_populates="vouchers",
        sa_relationship_kwargs={"lazy": "selectin"},
    )

    first_login_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True),
    )
    expired_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True, index=True),
    )

    total_upload_bytes: int = Field(default=0, sa_column=Column(BigInteger, default=0))
    total_download_bytes: int = Field(
        default=0,
        sa_column=Column(BigInteger, default=0),
    )

    lock_version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, server_default=text("'{}'::jsonb")),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(
            DateTime(timezone=True),
            nullable=True,
            onupdate=text("now()"),
        ),
    )
    updated_by: str | None = Field(default=None, max_length=64)


# ==============================================================================
# 3. INVOICE SYSTEM (Postpaid Billing)
# ==============================================================================


class InvoiceStatus(StrEnum):
    """Lifecycle status of an invoice."""

    DRAFT = "draft"
    SENT = "sent"
    PAID = "paid"
    OVERDUE = "overdue"
    CANCELLED = "cancelled"


class Invoice(SQLModel, table=True):
    """
    [BILLING] Invoice records for postpaid billing.
    """

    __tablename__ = "invoices"
    __table_args__ = (
        Index("ix_invoice_number", "invoice_number", unique=True),
        Index("ix_invoice_username", "username"),
        Index("ix_invoice_status_due", "status", "due_date"),
    )

    id: int | None = Field(default=None, primary_key=True)

    invoice_number: str = Field(
        unique=True,
        index=True,
        max_length=50,
        nullable=False,
    )

    username: str = Field(
        index=True,
        max_length=64,
        nullable=False,
    )
    customer_name: str | None = Field(
        default=None,
        max_length=100,
    )
    customer_email: str | None = Field(
        default=None,
        max_length=255,
    )

    period_start: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    period_end: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )

    # Financials (Decimal)
    subtotal: Decimal = Field(
        default=Decimal("0.00"),
        sa_column=Column(Numeric(12, 2), nullable=False),
    )
    tax_rate: Decimal = Field(
        default=Decimal("0.00"),
        sa_column=Column(Numeric(5, 2), nullable=False),
    )
    tax_amount: Decimal = Field(
        default=Decimal("0.00"),
        sa_column=Column(Numeric(12, 2), nullable=False),
    )
    total: Decimal = Field(
        default=Decimal("0.00"),
        sa_column=Column(Numeric(12, 2), nullable=False),
    )
    currency: str = Field(default="IDR", max_length=3)

    status: InvoiceStatus = Field(
        default=InvoiceStatus.DRAFT,
        sa_column=Column(
            SaEnum(InvoiceStatus, native_enum=False),
            nullable=False,
            index=True,
        ),
    )
    issue_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    due_date: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    paid_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )

    payment_transaction_id: int | None = Field(
        default=None,
        description="FK to payment_transactions if paid online",
    )
    payment_method: str | None = Field(
        default=None,
        max_length=50,
    )
    payment_reference: str | None = Field(
        default=None,
        max_length=100,
    )

    notes: str | None = Field(
        default=None,
        max_length=500,
    )

    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )

    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
    created_by: str | None = Field(default=None, max_length=64)
