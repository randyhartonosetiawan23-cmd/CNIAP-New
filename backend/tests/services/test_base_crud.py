from typing import TYPE_CHECKING

import pytest
from app.domains.radius.models.radius_models import Nas
from app.services.base import CRUDBase
from pydantic import BaseModel

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


# Simple schemas for testing CRUDBase with Nas model
class NasTestCreate(BaseModel):
    nasname: str
    shortname: str
    type: str = "other"
    secret: str


class NasTestUpdate(BaseModel):
    shortname: str | None = None
    description: str | None = None


@pytest.mark.asyncio
async def test_crud_base_integrity_error(db_session: AsyncSession):
    """Test that IntegrityError is caught and raised as ValueError."""
    crud = CRUDBase[Nas, NasTestCreate, NasTestUpdate](Nas)

    # Create first NAS
    obj_in = NasTestCreate(
        nasname="10.10.10.10",
        shortname="test-1",
        secret="secret123",
    )
    await crud.create(db_session, obj_in=obj_in)

    # Try to create another with same nasname (unique constraint)
    with pytest.raises(ValueError, match="Constraint violation"):
        obj_in_duplicate = NasTestCreate(
            nasname="10.10.10.10",
            shortname="test-2",
            secret="secret456",
        )
        await crud.create(db_session, obj_in=obj_in_duplicate)


@pytest.mark.asyncio
async def test_crud_base_get_multi_with_total(db_session: AsyncSession):
    """Test get_multi_with_total functionality including count."""
    crud = CRUDBase[Nas, NasTestCreate, NasTestUpdate](Nas)

    # Seed data
    await crud.create(
        db_session,
        obj_in=NasTestCreate(nasname="10.20.20.1", shortname="m1", secret="s"),
    )
    await crud.create(
        db_session,
        obj_in=NasTestCreate(nasname="10.20.20.2", shortname="m2", secret="s"),
    )

    items, total = await crud.get_multi_with_total(db_session, limit=1)
    assert total >= 2
    assert len(items) == 1


@pytest.mark.asyncio
async def test_crud_base_update_with_dict(db_session: AsyncSession):
    """Test update method with a dictionary instead of a schema."""
    crud = CRUDBase[Nas, NasTestCreate, NasTestUpdate](Nas)
    obj = await crud.create(
        db_session,
        obj_in=NasTestCreate(nasname="10.30.30.1", shortname="orig", secret="s"),
    )

    updated = await crud.update(
        db_session,
        db_obj=obj,
        obj_in={"shortname": "updated-via-dict"},
    )
    assert updated.shortname == "updated-via-dict"


@pytest.mark.asyncio
async def test_crud_base_soft_delete_lifecycle(db_session: AsyncSession):
    """Test soft delete if model supports it (Nas does not usually, but let's check)."""
    # Nas model in this app might not have is_deleted.
    # Let's check a model that does, e.g., InternetPlan
    from app.domains.billing.models.billing import InternetPlan
    from app.domains.billing.schemas.billing import (
        InternetPlanCreate,
        InternetPlanUpdate,
    )

    crud = CRUDBase[InternetPlan, InternetPlanCreate, InternetPlanUpdate](InternetPlan)
    plan = await crud.create(
        db_session,
        obj_in=InternetPlanCreate(name="Soft Delete Test", slug="soft-test", price=100),
    )

    # Soft delete (default)
    removed = await crud.remove(db_session, id=plan.id)
    assert removed.is_deleted is True

    # Verify get_multi_with_total filters it out by default
    items, _ = await crud.get_multi_with_total(db_session, filter_soft_deleted=True)
    assert all(item.id != plan.id for item in items)

    # Hard delete
    await crud.remove(db_session, id=plan.id, hard_delete=True)
    found = await crud.get(db_session, plan.id)
    assert found is None
