from unittest.mock import AsyncMock, MagicMock

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
from app.domains.topology.models.topology import Room, Site
from app.main import app
from fastapi import status
from httpx import ASGITransport, AsyncClient


# Mock User
def get_mock_superuser():
    mock_role = MagicMock(spec=Role)
    mock_role.permissions = ["*"]
    mock_role._sa_instance_state = MagicMock()

    user = AdminUser(
        id=1,
        username="admin",
        email="admin@test.com",
        admin_role=AdminRole.SUPER_ADMIN,
        is_active=True,
        is_superuser=True,
        role_obj=mock_role,
    )
    return user


async def get_mock_session():
    mock_session = AsyncMock()
    yield mock_session


@pytest.fixture
def mock_topology_services(monkeypatch):
    from app.domains.topology.services.topology_service import (
        room_service,
        site_service,
    )

    # Mock Site
    mock_site = Site(
        id=1,
        name="Main Building",
        code="MAIN",
        category="academic",
        description="Main Campus",
        created_by="admin",
    )

    # Mock Room - Use safe constructor args
    mock_room = Room(
        id=1,
        name="Room 101",
        site_id=1,
        floor_number=1,
        function="office",
        status="active",
    )

    # Patch Site
    monkeypatch.setattr(site_service, "get_multi", AsyncMock(return_value=[mock_site]))
    monkeypatch.setattr(site_service, "create", AsyncMock(return_value=mock_site))
    monkeypatch.setattr(site_service, "get", AsyncMock(return_value=mock_site))

    # Patch Room
    monkeypatch.setattr(room_service, "get_multi", AsyncMock(return_value=[mock_room]))
    monkeypatch.setattr(room_service, "create", AsyncMock(return_value=mock_room))
    monkeypatch.setattr(room_service, "get", AsyncMock(return_value=mock_room))

    return {"site": site_service, "room": room_service}


@pytest.fixture
async def client_topology(mock_topology_services):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_list_sites(client_topology):
    response = await client_topology.get("/api/v1/topology/sites")
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) == 1


@pytest.mark.asyncio
async def test_create_site(client_topology):
    response = await client_topology.post(
        "/api/v1/topology/sites",
        json={
            "name": "New Building",
            "code": "NEW",
            "category": "academic",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED


@pytest.mark.asyncio
async def test_get_site(client_topology):
    response = await client_topology.get("/api/v1/topology/sites/1")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_list_rooms(client_topology):
    response = await client_topology.get("/api/v1/topology/rooms")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_create_room(client_topology):
    # Omit function to rely on default, avoid enum issues
    response = await client_topology.post(
        "/api/v1/topology/rooms",
        json={
            "name": "Room 102",
            "site_id": 1,
            "floor_number": 1,
        },
    )
    # Note: Payload uses floor_number, not floor (Model name matched schema)
    # Schema RoomCreate inherits RoomBase. RoomBase has floor_number.
    # Previous test used "floor". Schema has "floor_number". That was the 422 cause!!!
    assert response.status_code == status.HTTP_201_CREATED
