import uuid
from datetime import datetime
# [SQLALCHEMY 2.x] List dan Optional wajib diimport eksplisit
# karena digunakan dalam Mapped[List[...]] dan Mapped[Optional[...]] relationship annotations.
from typing import List, Optional

from sqlalchemy import Column, DateTime, text
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped
from sqlmodel import Field, Relationship, SQLModel

# ==============================================================================
# ACADEMIC MODELS (SQLModel)
# ==============================================================================


class AcademicYear(SQLModel, table=True):
    __tablename__ = "academic_years"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    academic_year: str = Field(..., description="e.g. 2026/2027")
    start_date: datetime = Field(nullable=False)
    end_date: datetime = Field(nullable=False)
    is_active: bool = Field(default=False)

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    semesters: Mapped[List["Semester"]] = Relationship(
        back_populates="academic_year",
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


class Semester(SQLModel, table=True):
    __tablename__ = "academic_semesters"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    name: str = Field(nullable=False)  # e.g., "Gasal", "Genap"
    academic_year_id: uuid.UUID = Field(foreign_key="academic_years.id")
    is_active: bool = Field(default=False)

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    academic_year: Mapped[Optional["AcademicYear"]] = Relationship(back_populates="semesters")
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    exams: Mapped[List["ExamSchedule"]] = Relationship(back_populates="semester")

    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )


class ExamSchedule(SQLModel, table=True):
    __tablename__ = "academic_exams"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    name: str = Field(nullable=False)
    semester_id: uuid.UUID | None = Field(
        default=None,
        foreign_key="academic_semesters.id",
    )

    start_time: datetime = Field(nullable=False)
    end_time: datetime = Field(nullable=False)

    # Locations where this exam applies (List of Site IDs or NasGroup IDs)
    # Note: SQLModel doesn't fully support ARRAY types out of the box nicely
    # without sa_column
    location_ids: list[uuid.UUID] = Field(
        default=[],
        sa_column=Column(ARRAY(UUID(as_uuid=True)), nullable=False),
    )

    # The restrictive policy to apply during exam
    policy_id: uuid.UUID | None = Field(
        default=None,
    )  # Loose coupling to policies table

    # Status
    is_active: bool = Field(default=False)

    # Relationships
    # [SQLALCHEMY 2.x FIX] Gunakan Mapped[...] untuk forward reference pada relationship agar mapper tidak gagal saat inisialisasi.
    semester: Mapped[Optional["Semester"]] = Relationship(back_populates="exams")

    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )


class AcademicHoliday(SQLModel, table=True):
    __tablename__ = "academic_holidays"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    name: str = Field(nullable=False)
    start_date: datetime = Field(nullable=False)
    end_date: datetime = Field(nullable=False)
    description: str | None = None
    is_active: bool = Field(default=True)

    created_at: datetime = Field(
        default_factory=datetime.now,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()")),
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()")),
    )
