from typing import Generic, TypeVar

from pydantic import BaseModel, ConfigDict

T = TypeVar("T")

class BaseSchema(BaseModel):
    """Base Pydantic model for all schemas."""
    model_config = ConfigDict(from_attributes=True)

class PaginatedResponse(BaseSchema, Generic[T]):
    """Standard paginated response."""
    items: list[T]
    total: int
    page: int
    size: int
    pages: int
