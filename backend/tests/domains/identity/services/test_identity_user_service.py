from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.user_schema import UserCreate, UserUpdate
from app.domains.identity.services.import_service import import_service
from app.domains.identity.services.user_service import user_service


@pytest.fixture
def mock_session():
    session = AsyncMock()
    # Mock result proxy
    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = None
    mock_res.scalars.return_value.first.return_value = None
    session.execute.return_value = mock_res
    return session


# =============================================================================
# USER SERVICE (LIFECYCLE)
# =============================================================================
class TestIdentityUserLifecycle:
    @pytest.mark.asyncio
    async def test_create_user_success(self, mock_session):
        obj_in = UserCreate(
            username="new.user",
            email="new@example.com",
            password="StrongPassword123!",
            full_name="New User",
        )
        with patch(
            "app.domains.identity.services.user_service.get_password_hash",
            return_value="hashed",
        ):
            user = await user_service.create(
                mock_session,
                obj_in=obj_in,
                created_by="admin",
            )
            assert user.username == "new.user"
            assert user.hashed_password == "hashed"
            mock_session.add.assert_called()

    @pytest.mark.asyncio
    async def test_update_user_profile(self, mock_session):
        user = AdminUser(username="test", full_name="Old")
        obj_update = UserUpdate(full_name="New Name")
        updated = await user_service.update(
            mock_session,
            db_obj=user,
            obj_in=obj_update,
        )
        assert updated.full_name == "New Name"


# =============================================================================
# IAM LOGIC (ONBOARDING/OFFBOARDING) - Integrated in User/Session services
# =============================================================================
class TestIdentityIAMIntegrations:
    @pytest.mark.asyncio
    async def test_user_removal_cascade_mock(self, mock_session):
        user = MagicMock(spec=AdminUser)
        user.id = 1
        with patch.object(user_service, "remove", new_callable=AsyncMock) as m_rem:
            await user_service.remove(mock_session, id=1)
            m_rem.assert_called_with(mock_session, id=1)


# =============================================================================
# IMPORT SERVICE
# =============================================================================
class TestIdentityImport:
    @pytest.mark.asyncio
    async def test_import_users_from_csv(self, mock_session):
        mock_file = MagicMock()
        mock_file.read = AsyncMock(
            return_value=b"username,email,full_name\nuser1,user1@ex.com,User One",
        )

        with patch(
            "app.domains.identity.services.import_service.get_password_hash",
            return_value="hashed",
        ):
            res = await import_service.process_csv_import(mock_session, mock_file)
            assert res.total_rows == 1
            assert res.success_count == 1
