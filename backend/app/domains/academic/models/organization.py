import uuid
from datetime import datetime
# [SQLALCHEMY 2.x] List dan Optional wajib diimport eksplisit
# karena digunakan dalam Mapped[List[...]] dan Mapped[Optional[...]] relationship annotations.
from typing import List, Optional

from sqlalchemy import Column, DateTime, text
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel


class Faculty(SQLModel, table=True):
    """
    [ORG] Fakultas / Unit Utama.
    Example: Fakultas Teknik, Fakultas Ekonomi.
    """

    __tablename__ = "academic_faculties"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)

    code: str = Field(index=True, unique=True, max_length=20, nullable=False)
    name: str = Field(unique=True, index=True, max_length=100, nullable=False)
    description: str | None = Field(default=None, max_length=255)

    is_active: bool = Field(default=True)

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    departments: Mapped[List["Department"]] = Relationship(
        back_populates="faculty",
        sa_relationship_kwargs={"cascade": "all, delete-orphan"},
    )

    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )


class Department(SQLModel, table=True):
    """
    [ORG] Jurusan / Program Studi.
    Example: Teknik Informatika, Manajemen.
    """

    __tablename__ = "academic_departments"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)

    code: str = Field(index=True, unique=True, max_length=20, nullable=False)
    name: str = Field(index=True, max_length=100, nullable=False)

    faculty_id: uuid.UUID = Field(foreign_key="academic_faculties.id", nullable=False)

    is_active: bool = Field(default=True)

    # Relationships
    faculty: Faculty = Relationship(back_populates="departments")

    # [ORG] Hierarchical Groups (Adjacency List)
    parent_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="academic_departments.id",
        nullable=True,
    )
    # Recursive relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    children: Mapped[List["Department"]] = Relationship(
        sa_relationship_kwargs={"cascade": "all", "remote_side": "Department.id"},
    )

    # Forward ref to Profile defined in profile.py (needs string ref if circular import issues)
    # profiles: list["AcademicProfile"] = Relationship(back_populates="department")

    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
