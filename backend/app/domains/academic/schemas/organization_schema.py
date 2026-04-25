from typing import TYPE_CHECKING

from pydantic import BaseModel, ConfigDict

if TYPE_CHECKING:
    from datetime import datetime
    from uuid import UUID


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
