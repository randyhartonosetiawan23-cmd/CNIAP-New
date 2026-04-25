from typing import TYPE_CHECKING

import pytest
from app.domains.radius.models.radius_models import RadCheck, RadReply, RadUserGroup
from app.domains.radius.schemas.radius_common import (
    RadiusAttribute,
    RadiusAttributeKind,
)
from app.domains.radius.schemas.radius_user import RadiusUserCreate, RadiusUserUpdate
from app.domains.radius.services.radius_service import RadiusService
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


# Integration tests use real DB via db_session fixture
@pytest.mark.asyncio
class TestRadiusLifecycle:
    async def test_create_user_atomic(self, db_session: AsyncSession) -> None:
        """Test complete user creation flow."""
        service = RadiusService()
        username = "int_user_1"

        # Cleanup
        await service.delete_user(db_session, username)

        # Prepare Data
        user_in = RadiusUserCreate(
            username=username,
            password="securePassword123!",
            comment="Integration Test User",
            groups=["default", "premium"],
            custom_attributes=[
                RadiusAttribute(
                    kind=RadiusAttributeKind.CHECK,
                    attribute="Simultaneous-Use",
                    op=":=",
                    value="1",
                ),
                RadiusAttribute(
                    kind=RadiusAttributeKind.REPLY,
                    attribute="Reply-Message",
                    op=":=",
                    value="Welcome",
                ),
            ],
        )

        # Action
        await service.create_user(db_session, user_in, created_by="tester")

        # Verify RadCheck (Password)
        stmt = select(RadCheck).where(
            RadCheck.username == username,
            RadCheck.attribute == "Cleartext-Password",
        )
        res = await db_session.execute(stmt)
        pwd_check = res.scalars().first()
        assert pwd_check is not None
        assert pwd_check.value == "securePassword123!"

        # Verify RadCheck (Custom)
        stmt = select(RadCheck).where(
            RadCheck.username == username,
            RadCheck.attribute == "Simultaneous-Use",
        )
        res = await db_session.execute(stmt)
        custom_check = res.scalars().first()
        assert custom_check is not None
        assert custom_check.value == "1"

        # Verify RadUserGroup
        stmt = (
            select(RadUserGroup)
            .where(RadUserGroup.username == username)
            .order_by(RadUserGroup.priority)
        )
        res = await db_session.execute(stmt)
        groups = res.scalars().all()
        assert len(groups) == 2
        assert groups[0].groupname == "default"
        assert groups[1].groupname == "premium"

        # Verify RadReply
        stmt = select(RadReply).where(RadReply.username == username)
        res = await db_session.execute(stmt)
        reply = res.scalars().first()
        assert reply is not None
        assert reply.attribute == "Reply-Message"
        assert reply.value == "Welcome"

    @pytest.mark.asyncio
    async def test_update_user_atomic(self, db_session: AsyncSession) -> None:
        """Test user update flow."""
        service = RadiusService()
        username = "int_user_update"

        # Setup
        await service.delete_user(db_session, username)
        create_in = RadiusUserCreate(
            username=username,
            password="oldPassword1!",
            groups=["old_group"],
        )
        await service.create_user(db_session, create_in, created_by="tester")

        # Update
        update_in = RadiusUserUpdate(
            password="NewPassword1!",
            groups=["new_group_1", "new_group_2"],  # Full replace
            comment="Updated Comment",
        )

        updated = await service.update_user(
            db_session,
            username,
            update_in,
            updated_by="updater",
        )
        assert updated is not None
        assert updated.value == "NewPassword1!"

        # Verify Groups Replaced
        stmt = (
            select(RadUserGroup)
            .where(RadUserGroup.username == username)
            .order_by(RadUserGroup.priority)
        )
        res = await db_session.execute(stmt)
        groups = res.scalars().all()
        assert len(groups) == 2
        assert groups[0].groupname == "new_group_1"
        assert groups[1].groupname == "new_group_2"

        # Verify Comment
        stmt = select(RadCheck).where(
            RadCheck.username == username,
            RadCheck.attribute == "Cleartext-Password",
        )
        res = await db_session.execute(stmt)
        check = res.scalars().one()
        assert check.comment == "Updated Comment"

    async def test_get_user_details_bulk(self, db_session: AsyncSession) -> None:
        """Test bulk retrieval logic."""
        service = RadiusService()
        users = ["bulk_1", "bulk_2", "bulk_3"]

        # Setup
        for u in users:
            await service.delete_user(db_session, u)
            await service.create_user(
                db_session,
                RadiusUserCreate(username=u, password="bulkPassword1!", groups=["g1"]),
                created_by="tester",
            )

        # Action
        details = await service.get_users_details_bulk(db_session, users)

        # Verify
        assert len(details) == 3
        found_users = {d.username for d in details}
        assert found_users == set(users)

        for d in details:
            assert d.groups == ["g1"]

        # Startup Cleanup
        for u in users:
            await service.delete_user(db_session, u)

    @pytest.mark.asyncio
    async def test_duplicate_user_error(self, db_session: AsyncSession) -> None:
        """Verify duplicate user raises ValueError."""
        service = RadiusService()
        username = "dup_user"

        await service.delete_user(db_session, username)

        # First Create
        await service.create_user(
            db_session,
            RadiusUserCreate(username=username, password="userPassword1!"),
            created_by="tester",
        )

        # Second Create
        with pytest.raises(ValueError, match="already registered"):
            await service.create_user(
                db_session,
                RadiusUserCreate(username=username, password="dupPassword1!"),
                created_by="tester",
            )
