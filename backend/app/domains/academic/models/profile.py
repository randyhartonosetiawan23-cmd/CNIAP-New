import uuid
from datetime import datetime
# [SQLALCHEMY 2.x] List dan Optional wajib diimport eksplisit
# karena digunakan dalam Mapped[List[...]] dan Mapped[Optional[...]] relationship annotations.
from typing import List, Optional

from sqlalchemy import Column, DateTime, text
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel

from app.domains.academic.models.organization import Department


class AcademicProfile(SQLModel, table=True):
    """
    [PROFILE] Extended User Profile for Students/Staff.
    Linked to RADIUS tables via 'username'.
    """

    __tablename__ = "academic_profiles"

    # We use username as the PK (One-to-One with RadCheck)
    username: str = Field(primary_key=True, index=True, max_length=64)

    # Identification
    nim: str | None = Field(
        default=None,
        index=True,
        max_length=20,
        description="Student/Staff ID",
    )
    full_name: str = Field(max_length=100, nullable=False)

    # Batch Year (Angkatan) - for Graduate Deactivation
    batch_year: int | None = Field(
        default=None,
        index=True,
        description="Year of entry (e.g., 2021)",
    )

    # Organization
    department_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="academic_departments.id",
        nullable=True,
    )

    # Contact & Info
    email: str | None = Field(default=None, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    address: str | None = Field(default=None, max_length=255)
    avatar_url: str | None = Field(default=None, max_length=512)

    # [SECURITY] Password Policy
    password_changed_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
    must_change_password: bool = Field(
        default=False,
        description="Force user to change password on next login.",
    )
    password_expires_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        description="When the current password expires.",
    )

    # [BILLING] Quota Automation
    usage_limit_reset_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
        description="Next scheduled quota reset.",
    )

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    department: Mapped[Optional["Department"]] = Relationship()

    # Audit
    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
