from unittest.mock import AsyncMock, MagicMock

import pytest
from app.core import (
    SYSTEM_ROLES,
    get_all_permissions,
    init_system_roles,
    validate_role_permissions,
)
from sqlalchemy.exc import SQLAlchemyError

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.execute = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    return session


async def test_init_system_roles_create_all(mock_session):
    # Simulate DB having no roles initially
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None
    mock_session.execute.return_value = mock_result

    result = await init_system_roles(mock_session)

    assert result["created"] == len(SYSTEM_ROLES)
    assert result["updated"] == 0
    assert result["skipped"] == 0
    assert mock_session.add.call_count == len(SYSTEM_ROLES)
    mock_session.commit.assert_called_once()


async def test_init_system_roles_skip_all(mock_session):
    # Simulate DB already having the exact correct roles
    mock_result = MagicMock()

    def mock_scalar_side_effect(*args):
        # We need a Role object that matches each SYSTEM_ROLE dict
        # We assume the calls to scalar_one_or_none are in order of SYSTEM_ROLES loop
        # Instead, we just yield a perfectly matching role for any call
        # the loop is internal to init_system_roles, and we can just return
        # a role matching the current SYSTEM_ROLES iteration implicitly
        pass

    # A simpler way is to just define a class that mimics the existing record
    class MockRole:
        def __init__(self, slug, permissions, is_system):
            self.slug = slug
            self.permissions = permissions
            self.is_system = is_system

    # Return roles that match exactly
    side_effects = [MockRole(r["slug"], r["permissions"], True) for r in SYSTEM_ROLES]
    mock_result.scalar_one_or_none.side_effect = side_effects
    mock_session.execute.return_value = mock_result

    result = await init_system_roles(mock_session)

    assert result["created"] == 0
    assert result["updated"] == 0
    assert result["skipped"] == len(SYSTEM_ROLES)
    mock_session.add.assert_not_called()
    mock_session.commit.assert_called_once()


async def test_init_system_roles_update_permissions(mock_session):
    # Simulate DB having roles but permissions are outdated
    mock_result = MagicMock()

    class MockRole:
        def __init__(self, slug, permissions, is_system):
            self.slug = slug
            self.permissions = permissions
            self.is_system = is_system

    # Only provide 1 permission so it forces an update
    side_effects = [MockRole(r["slug"], ["old_perm"], True) for r in SYSTEM_ROLES]
    mock_result.scalar_one_or_none.side_effect = side_effects
    mock_session.execute.return_value = mock_result

    result = await init_system_roles(mock_session)

    assert result["created"] == 0
    assert result["updated"] == len(SYSTEM_ROLES)
    assert result["skipped"] == 0
    assert mock_session.add.call_count == len(SYSTEM_ROLES)
    mock_session.commit.assert_called_once()


async def test_init_system_roles_update_system_flag(mock_session):
    # Simulate DB having roles but is_system is False
    mock_result = MagicMock()

    class MockRole:
        def __init__(self, slug, permissions, is_system):
            self.slug = slug
            self.permissions = permissions
            self.is_system = is_system

    side_effects = [MockRole(r["slug"], r["permissions"], False) for r in SYSTEM_ROLES]
    mock_result.scalar_one_or_none.side_effect = side_effects
    mock_session.execute.return_value = mock_result

    result = await init_system_roles(mock_session)

    assert result["created"] == 0
    assert result["updated"] == len(SYSTEM_ROLES)
    assert result["skipped"] == 0
    # verify `is_system` was set to True
    for role in side_effects:
        assert role.is_system is True
    assert mock_session.add.call_count == len(SYSTEM_ROLES)
    mock_session.commit.assert_called_once()


async def test_init_system_roles_rollback_on_error(mock_session):
    # Simulate DB error during execution
    mock_session.execute.side_effect = SQLAlchemyError("DB failure")

    with pytest.raises(SQLAlchemyError):
        await init_system_roles(mock_session)

    mock_session.rollback.assert_called_once()
    mock_session.commit.assert_not_called()


def test_get_all_permissions():
    perms = get_all_permissions()
    assert isinstance(perms, list)
    assert len(perms) > 0


def test_validate_role_permissions():
    all_perms = get_all_permissions()
    valid_perm = all_perms[0]

    result = validate_role_permissions([valid_perm, "invalid:fake:perm"])

    assert result["is_valid"] is False
    assert result["validation_passed"] is False
    assert valid_perm in result["valid"]
    assert "invalid:fake:perm" in result["unknown"]
