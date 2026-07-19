# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class FacultyBase(BaseModel):
    code: str
    name: str
    description: str | None = None
    is_active: bool = True


class FacultyCreate(FacultyBase):
    pass


class FacultyUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    description: str | None = None
    is_active: bool | None = None


class FacultyRead(FacultyBase):
    id: UUID
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


class DepartmentBase(BaseModel):
    code: str
    name: str
    faculty_id: UUID
    parent_id: UUID | None = None
    is_active: bool = True


class DepartmentCreate(DepartmentBase):
    pass


class DepartmentUpdate(BaseModel):
    code: str | None = None
    name: str | None = None
    faculty_id: UUID | None = None
    parent_id: UUID | None = None
    is_active: bool | None = None


class DepartmentRead(DepartmentBase):
    id: UUID
    parent_id: UUID | None = None
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
