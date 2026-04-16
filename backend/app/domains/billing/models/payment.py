# [CRITICAL] Do NOT use '' here.
# Use explicit typing.Optional, typing.List, typing.Dict for compatibility.

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    Integer,
    Numeric,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper untuk datetime timezone-aware (UTC)."""
    return datetime.now(UTC)


# ==============================================================================
# ENUMS
# ==============================================================================


class PaymentStatus(StrEnum):
    """Status Siklus Hidup Transaksi."""

    PENDING = "pending"  # Menunggu pembayaran
    PAID = "paid"  # Sukses (Settlement)
    FAILED = "failed"  # Gagal dari gateway / saldo kurang
    EXPIRED = "expired"  # Waktu pembayaran habis
    REFUNDED = "refunded"  # Dana dikembalikan
    CANCELLED = "cancelled"  # Dibatalkan user/admin sebelum bayar
    CHALLENGE = "challenge"  # Fraud detection system flag (Midtrans specific)


class PaymentProvider(StrEnum):
    """Penyedia Layanan Pembayaran."""

    MANUAL = "manual"  # Cash / Transfer Manual (Verifikasi Admin)
    MIDTRANS = "midtrans"
    XENDIT = "xendit"
    STRIPE = "stripe"
    OTHER = "other"


# ==============================================================================
# PAYMENT METHOD CONFIGURATION
# ==============================================================================


class PaymentMethod(SQLModel, table=True):
    """
    [BILLING] Konfigurasi Metode Pembayaran.
    Misal: 'BCA Virtual Account', 'GoPay', 'Indomaret'.
    """

    __tablename__ = "payment_methods"

    id: int | None = Field(default=None, primary_key=True)

    code: str = Field(
        unique=True,
        index=True,
        max_length=50,
        description="Kode unik internal/slug (mis. bca_va, gopay).",
    )
    name: str = Field(max_length=100, nullable=False, description="Nama tampilan.")

    provider: PaymentProvider = Field(
        default=PaymentProvider.MANUAL,
        index=True,
        description="Gateway yang menangani metode ini.",
    )

    is_active: bool = Field(default=True)

    # Fee Config (Financial Logic)
    # Menggunakan Decimal untuk presisi, bukan Float.
    fee_flat: int = Field(
        default=0,
        ge=0,
        description="Biaya admin flat dalam satuan terkecil (Rupiah).",
    )
    fee_percent: Decimal = Field(
        default=Decimal("0.00"),
        sa_column=Column(Numeric(5, 2), nullable=False, server_default=text("0.00")),
        description="Biaya admin persen (contoh: 0.70 untuk 0.7%).",
    )

    # UI Helpers
    logo_url: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=255)
    min_amount: int = Field(default=0, description="Minimal nominal transaksi.")

    # [ENTERPRISE] Audit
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


# ==============================================================================
# PAYMENT TRANSACTION (The Ledger)
# ==============================================================================


class PaymentTransaction(SQLModel, table=True):
    """
    [BILLING] Transaksi Pembayaran (Ledger).

    Secure SDLC Notes:
    - Menggunakan `transaction_uid` (UUID) untuk eksposur ke Gateway/Frontend.
    - Menyimpan Snapshot harga item saat pembelian (Immutable History).
    - Mencatat IP & User Agent untuk audit trail anti-fraud.
    """

    __tablename__ = "payment_transactions"
    __table_args__ = (
        Index("ix_payment_trx_uid", "transaction_uid", unique=True),
        Index("ix_payment_trx_order_id", "order_id", unique=True),
        Index("ix_payment_trx_external_id", "external_id"),
        Index("ix_payment_trx_status", "status"),
        Index("ix_payment_trx_user", "username"),
        Index("ix_payment_trx_date", "created_at"),
        Index(
            "ix_payment_trx_gateway_response",
            "gateway_response",
            postgresql_using="gin",
        ),
    )

    # Internal ID (BigInt for scalability)
    id: int | None = Field(
        default=None,
        sa_column=Column(BigInteger, primary_key=True, autoincrement=True),
    )

    # [SECURITY] Public ID (Anti-Enumeration)
    # Gunakan ini untuk parameter callback URL atau redirect URL.
    transaction_uid: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        nullable=False,
        description="ID publik yang aman untuk diekspos.",
    )

    # Business ID (Human Readable)
    # Format: INV/{YYYYMMDD}/{RANDOM_CHARS}
    order_id: str = Field(
        max_length=64,
        nullable=False,
        description="Nomor Invoice unik sistem.",
    )

    # Gateway Reference
    external_id: str | None = Field(
        default=None,
        max_length=100,
        description="ID referensi dari Payment Gateway (mis. Midtrans Order ID).",
    )

    # Customer Info
    username: str = Field(
        index=True,
        max_length=64,
        nullable=False,
        description="User yang ditagih.",
    )
    client_ip: str | None = Field(
        default=None,
        max_length=45,
        description="IP Address pembuat transaksi.",
    )
    user_agent: str | None = Field(
        default=None,
        max_length=255,
        description="Browser/Device info.",
    )

    # Item Snapshot (Polymorphic & Immutable)
    # Kita simpan snapshot nama/tipe agar jika Plan dihapus, history tetap valid.
    item_type: str = Field(max_length=50, description="voucher / internet_plan")
    item_id: str = Field(
        max_length=64,
        description="ID referensi item (disimpan sebagai string)",
    )
    item_name: str = Field(
        max_length=100,
        description="Snapshot nama item saat pembelian",
    )

    # Financials (Integer for IDR to avoid rounding errors)
    amount: int = Field(
        nullable=False,
        ge=0,
        description="Harga item dasar (Subtotal).",
    )
    admin_fee: int = Field(default=0, ge=0, description="Biaya layanan/gateway.")
    total_amount: int = Field(
        nullable=False,
        ge=0,
        description="Total yang harus dibayar (Amount + Fee).",
    )
    currency: str = Field(default="IDR", max_length=3)

    # Payment State
    status: PaymentStatus = Field(default=PaymentStatus.PENDING)
    provider: PaymentProvider = Field(default=PaymentProvider.MANUAL)
    payment_method_code: str | None = Field(
        default=None,
        max_length=50,
        description="Metode yang dipilih user (mis. bca_va).",
    )
    payment_channel: str | None = Field(
        default=None,
        max_length=50,
        description="Channel detail (mis. VA Number).",
    )

    # Gateway Interaction
    payment_url: str | None = Field(
        default=None,
        max_length=500,
        description="Link redirect pembayaran (Snap URL).",
    )
    virtual_account_number: str | None = Field(
        default=None,
        max_length=50,
        description="Nomor VA jika ada.",
    )

    # [AUDIT] Raw Response from Gateway (Debugging)
    # Disimpan tapi hati-hati jangan bocorkan PII di log aplikasi
    gateway_response: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )

    # [ENTERPRISE] Concurrency Control
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
        description="Optimistic locking untuk mencegah double callback processing.",
    )

    # Timestamps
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
    paid_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    expired_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
