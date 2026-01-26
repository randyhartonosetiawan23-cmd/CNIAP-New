from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.models.role_model import AdminRole
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.user_schema import UserUpdate
from app.domains.identity.services.user_service import user_service


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.execute = AsyncMock()
    session.get = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.rollback = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_prevent_delete_last_superuser(mock_session):
    # Setup: Target is super admin
    target_user = AdminUser(
        id=1, admin_role=AdminRole.SUPER_ADMIN, is_active=True, is_deleted=False
    )
    mock_session.get.return_value = target_user

    # Mock count: 1 active super admin
    mock_count_result = MagicMock()
    mock_count_result.scalar.return_value = 1
    mock_session.execute.return_value = mock_count_result

    # Execute & Verify
    with pytest.raises(
        ValueError, match="Cannot delete the last active Super Administrator"
    ):
        await user_service.remove(mock_session, id=1)


@pytest.mark.asyncio
async def test_allow_delete_when_multiple_superusers(mock_session):
    # Setup: Target is super admin
    target_user = AdminUser(
        id=1, admin_role=AdminRole.SUPER_ADMIN, is_active=True, is_deleted=False
    )
    mock_session.get.return_value = target_user

    # Mock count: 2 active super admins
    mock_count_result = MagicMock()
    mock_count_result.scalar.return_value = 2
    mock_session.execute.return_value = mock_count_result

    # Mock base remove success
    with patch(
        "app.services.base.CRUDBase.remove", new_callable=AsyncMock
    ) as mock_base_remove:
        mock_base_remove.return_value = target_user

        # Execute
        result = await user_service.remove(mock_session, id=1)

        # Verify
        assert result == target_user
        mock_base_remove.assert_called_once()


@pytest.mark.asyncio
async def test_prevent_deactivate_last_superuser(mock_session):
    # Setup: Target is super admin
    db_user = AdminUser(
        id=1, admin_role=AdminRole.SUPER_ADMIN, is_active=True, is_deleted=False
    )
    mock_session.get.return_value = db_user

    # Mock count: 1 active super admin
    mock_count_result = MagicMock()
    mock_count_result.scalar.return_value = 1
    mock_session.execute.return_value = mock_count_result

    # Data to deactivate
    update_in = UserUpdate(is_active=False)

    # Execute & Verify
    with pytest.raises(
        ValueError, match="Cannot deactivate the last active Super Administrator"
    ):
        await user_service.update(mock_session, db_obj=db_user, obj_in=update_in)


@pytest.mark.asyncio
async def test_prevent_demote_last_superuser(mock_session):
    # Setup: Target is super admin
    db_user = AdminUser(
        id=1, admin_role=AdminRole.SUPER_ADMIN, is_active=True, is_deleted=False
    )
    mock_session.get.return_value = db_user

    # Mock count: 1 active super admin
    mock_count_result = MagicMock()
    mock_count_result.scalar.return_value = 1
    mock_session.execute.return_value = mock_count_result

    # Data to change role
    update_data = {"admin_role": AdminRole.NET_OPS}  # Demote to NetOps

    # Execute & Verify
    with pytest.raises(
        ValueError, match="Cannot demote the last active Super Administrator"
    ):
        await user_service.update(mock_session, db_obj=db_user, obj_in=update_data)


@pytest.mark.asyncio
async def test_allow_update_other_fields_on_last_superuser(mock_session):
    # Setup: Target is super admin
    db_user = AdminUser(
        id=1,
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_deleted=False,
        full_name="Old Name",
    )
    mock_session.get.return_value = db_user

    # Mock count: 1 active super admin
    mock_count_result = MagicMock()
    mock_count_result.scalar.return_value = 1
    mock_session.execute.return_value = mock_count_result

    # Build update
    update_in = UserUpdate(full_name="New Name")

    # Execute
    updated_user = await user_service.update(
        mock_session, db_obj=db_user, obj_in=update_in
    )

    # Verify
    assert updated_user.full_name == "New Name"
    mock_session.commit.assert_awaited()
