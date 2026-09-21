# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add the missing/deleted single-NAS SLA contract regression test.
# REASON  : The endpoint fabricated successful SLA data for an absent registry entity.
# IMPACT  : Radius router API contract coverage only.
# REF     : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-21

"""Contract regressions for the single-NAS SLA endpoint."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any, cast
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius import router as radius_router
from fastapi import HTTPException


class _EmptyScalarResult:
    def scalars(self) -> _EmptyScalarResult:
        return self

    def first(self) -> None:
        return None


@pytest.mark.asyncio
async def test_get_nas_sla_returns_not_found_for_missing_or_deleted_nas() -> None:
    """A deleted or absent NAS must not receive a fabricated SLA summary."""
    session = SimpleNamespace(execute=AsyncMock(return_value=_EmptyScalarResult()))

    with patch.object(
        radius_router._sla_calculator,
        "get_nas_sla",
        new_callable=AsyncMock,
    ) as get_sla:
        with pytest.raises(HTTPException) as error:
            await radius_router.get_nas_sla(
                nas_id=999_999,
                session=session,
                _=cast(Any, None),
                __=cast(Any, None),
            )

    statement = session.execute.await_args.args[0]
    assert "nas.is_deleted is false" in str(statement.compile()).lower()
    assert error.value.status_code == 404
    get_sla.assert_not_awaited()
