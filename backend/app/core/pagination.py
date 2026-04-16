"""
Pagination utilities for CNIAP API.

Provides a standard `PageParams` FastAPI dependency and `paginate()` helper
that wrap items + total into the canonical `PaginatedResponse[T]` shape.

Usage
-----
    from app.core.pagination import PageParams, paginate
    from app.common.schemas import PaginatedResponse

    @router.get("/", response_model=PaginatedResponse[MySchema])
    async def list_items(
        session: SessionDep,
        params: PageParams = Depends(),
    ):
        items, total = await service.get_multi_with_total(
            session, skip=params.skip, limit=params.size
        )
        return paginate(items, total, params, MySchema)
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import TypeVar

from fastapi import Query

from app.common.schemas.base import PaginatedResponse

T = TypeVar("T")

# ---------------------------------------------------------------------------
# Dependency
# ---------------------------------------------------------------------------

_DEFAULT_SIZE = 50
_MAX_SIZE = 500


@dataclass
class PageParams:
    """FastAPI injectable dependency for standard pagination query parameters.

    Query params exposed to callers:
      - ``page``  – 1-based page number  (default 1)
      - ``size``  – items per page        (default 50, max 500)

    Internal helpers:
      - ``skip``  – computed offset  (page-1) * size
      - ``limit`` – alias for size (matches SQLAlchemy convention)
    """

    page: int = Query(default=1, ge=1, description="Page number (1-based)")
    size: int = Query(
        default=_DEFAULT_SIZE,
        ge=1,
        le=_MAX_SIZE,
        description="Items per page (max 500)",
    )

    @property
    def skip(self) -> int:  # noqa: D401
        """Offset for SQL OFFSET clause."""
        return (self.page - 1) * self.size

    @property
    def limit(self) -> int:  # noqa: D401
        """Alias for `size` — matches SQLAlchemy .limit() convention."""
        return self.size


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------


def paginate(
    items: list,
    total: int,
    params: PageParams,
    schema_class: type | None = None,
) -> PaginatedResponse:
    """Wrap raw *items* + *total* count into a :class:`PaginatedResponse`.

    Args:
        items:        DB model instances or already-validated objects.
        total:        Total row count (from a COUNT query).
        params:       ``PageParams`` instance injected by FastAPI.
        schema_class: Optional Pydantic schema to coerce each item through
                      (calls ``schema_class.model_validate(item)``).

    Returns:
        A fully-populated :class:`PaginatedResponse` ready to return from
        a FastAPI route.
    """
    if schema_class is not None:
        validated = [schema_class.model_validate(i) for i in items]
    else:
        validated = list(items)

    pages = math.ceil(total / params.size) if total > 0 else 1

    return PaginatedResponse(
        items=validated,
        total=total,
        page=params.page,
        size=params.size,
        pages=pages,
    )


__all__ = ["PageParams", "paginate", "PaginatedResponse"]
