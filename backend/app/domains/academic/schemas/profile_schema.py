# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AcademicProfileBase(BaseModel):
    full_name: str
    nim: str | None = None
    department_id: UUID | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    avatar_url: str | None = None


class AcademicProfileCreate(AcademicProfileBase):
    username: str


class AcademicProfileUpdate(BaseModel):
    full_name: str | None = None
    nim: str | None = None
    department_id: UUID | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    avatar_url: str | None = None

    # Logic only (Admin)
    force_password_change: bool | None = None


class AcademicProfileRead(AcademicProfileBase):
    username: str
    must_change_password: bool
    password_expires_at: datetime | None
    usage_limit_reset_at: datetime | None

    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class PasswordExpiryStatus(BaseModel):
    must_change: bool
    expired: bool
    expiry_date: datetime | None
