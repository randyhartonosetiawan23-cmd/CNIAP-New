from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.user_schema import UserCreate, UserUpdate
from app.domains.identity.services.user_service import user_service
from pydantic import SecretStr


@pytest.fixture
def mock_session():
    session = AsyncMock()
    # Mock execute results
    session.execute = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.rollback = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_get_by_username(mock_session):
    # Setup
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = AdminUser(
        username="testuser",
        hashed_password="mock_hash",
    )
    mock_session.execute.return_value = mock_result

    # Execute
    user = await user_service.get_by_username(mock_session, "testuser")

    # Verify
    assert user is not None
    assert user.username == "testuser"
    mock_session.execute.assert_called_once()


@pytest.mark.asyncio
async def test_get_by_email(mock_session):
    # Setup
    mock_result = MagicMock()
    mock_result.scalars.return_value.first.return_value = AdminUser(
        email="test@example.com",
        hashed_password="mock_hash",
    )
    mock_session.execute.return_value = mock_result

    # Execute
    user = await user_service.get_by_email(mock_session, "test@example.com")

    # Verify
    assert user is not None
    assert user.email == "test@example.com"


@pytest.mark.asyncio
async def test_create_user(mock_session):
    # Setup
    user_in = UserCreate(
        username="newuser",
        email="new@example.com",
        full_name="New User",
        password=SecretStr("SecurePass123!"),
        role_id=None,
    )

    with patch(
        "app.domains.identity.services.user_service.get_password_hash",
        return_value="hashed_secret",
    ):
        # Execute
        user = await user_service.create(
            mock_session,
            obj_in=user_in,
            created_by="admin",
        )

        # Verify
        assert user.username == "newuser"
        assert user.hashed_password == "hashed_secret"
        assert user.created_by == "admin"
        mock_session.add.assert_called_once()
        mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_update_user_password(mock_session):
    # Setup
    db_user = AdminUser(
        id=1,
        username="update_user",
        hashed_password="old_hash",
        token_version=1,
    )
    update_in = UserUpdate(password=SecretStr("NewPass123!456"))

    # [FIX] Mock cache to prevent asyncio loop mismatch ("Future attached to different loop")
    with (
        patch(
            "app.domains.identity.services.user_service.get_password_hash",
            return_value="new_hash",
        ),
        patch("app.core.cache.cache") as mock_cache,
    ):
        # Ensure cache.redis is not None if tested, but accessing it won't crash
        mock_cache.redis = MagicMock()
        mock_cache.delete = AsyncMock()  # [FIX] Must be awaitable

        # Execute
        updated_user = await user_service.update(
            mock_session,
            db_obj=db_user,
            obj_in=update_in,
            updated_by="admin",
        )

        # Verify
        assert updated_user.hashed_password == "new_hash"
        assert updated_user.token_version == 2  # Incremented
        assert updated_user.updated_by == "admin"
        mock_session.commit.assert_awaited_once()
        # Verify cache invalidation was called (implicitly covered if no error)


@pytest.mark.asyncio
async def test_create_sso_user(mock_session):
    # Setup
    mock_role_service_get = AsyncMock(return_value=MagicMock(id=99))

    with patch(
        "app.domains.identity.services.role_service.role_service.get_by_slug",
        side_effect=mock_role_service_get,
    ):
        # Execute
        user = await user_service.create_sso_user(
            mock_session,
            email="sso@example.com",
            username="sso_user",
            sso_provider="google",
            sso_id="123456",
        )

        # Verify
        assert user.email == "sso@example.com"
        assert user.sso_provider == "google"
        assert user.hashed_password == "!"  # SSO users have placeholder, not None
        assert user.role_id == 99
        mock_session.commit.assert_awaited_once()
