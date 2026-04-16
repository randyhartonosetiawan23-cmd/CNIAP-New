from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from app.api.deps import get_current_user, get_session
from app.domains.academic.models.organization import Department, Faculty
from app.domains.identity.models.role_model import Role
from app.domains.identity.models.user_model import AdminRole, AdminUser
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
def mock_org_services(monkeypatch):
    from app.domains.academic.services.organization_service import (
        department_service,
        faculty_service,
    )

    f_id = uuid4()
    d_id = uuid4()

    mock_faculty = Faculty(id=f_id, name="Engineering", code="ENG", description="Eng")
    mock_dept = Department(id=d_id, name="Computer Science", code="CS", faculty_id=f_id)

    # Faculty Service
    monkeypatch.setattr(
        faculty_service,
        "get_multi",
        AsyncMock(return_value=[mock_faculty]),
    )
    monkeypatch.setattr(faculty_service, "create", AsyncMock(return_value=mock_faculty))
    monkeypatch.setattr(faculty_service, "get", AsyncMock(return_value=mock_faculty))

    # Department Service
    monkeypatch.setattr(
        department_service,
        "get_multi",
        AsyncMock(return_value=[mock_dept]),
    )
    monkeypatch.setattr(
        department_service,
        "get_by_faculty",
        AsyncMock(return_value=[mock_dept]),
    )
    monkeypatch.setattr(department_service, "create", AsyncMock(return_value=mock_dept))

    return {"faculty": faculty_service, "department": department_service}


@pytest.fixture
async def client_org(mock_org_services):
    app.dependency_overrides[get_session] = get_mock_session
    app.dependency_overrides[get_current_user] = get_mock_superuser

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client

    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_list_faculties(client_org):
    response = await client_org.get("/api/v1/organization/faculties")
    assert response.status_code == status.HTTP_200_OK
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) == 1


@pytest.mark.asyncio
async def test_list_faculties_error(client_org, mock_org_services):
    mock_org_services["faculty"].get_multi.side_effect = Exception("DB Error")
    response = await client_org.get("/api/v1/organization/faculties")
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == []


@pytest.mark.asyncio
async def test_create_faculty(client_org):
    response = await client_org.post(
        "/api/v1/organization/faculties",
        json={
            "name": "Science",
            "code": "SCI",
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["code"] == "ENG"  # mock


@pytest.mark.asyncio
async def test_get_faculty(client_org):
    fake_id = str(uuid4())
    response = await client_org.get(f"/api/v1/organization/faculties/{fake_id}")
    assert response.status_code == status.HTTP_200_OK


@pytest.mark.asyncio
async def test_get_faculty_not_found(client_org, mock_org_services):
    mock_org_services["faculty"].get.return_value = None
    fake_id = str(uuid4())
    response = await client_org.get(f"/api/v1/organization/faculties/{fake_id}")
    assert response.status_code == status.HTTP_404_NOT_FOUND


@pytest.mark.asyncio
async def test_list_departments(client_org):
    response = await client_org.get("/api/v1/organization/departments")
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) == 1


@pytest.mark.asyncio
async def test_list_departments_filtered(client_org, mock_org_services):
    fake_id = str(uuid4())
    response = await client_org.get(
        f"/api/v1/organization/departments?faculty_id={fake_id}",
    )
    assert response.status_code == status.HTTP_200_OK
    mock_org_services["department"].get_by_faculty.assert_called_once()


@pytest.mark.asyncio
async def test_list_departments_error(client_org, mock_org_services):
    mock_org_services["department"].get_multi.side_effect = Exception("DB Error")
    response = await client_org.get("/api/v1/organization/departments")
    assert response.status_code == status.HTTP_200_OK
    assert response.json() == []


@pytest.mark.asyncio
async def test_create_department(client_org):
    f_id = str(uuid4())
    response = await client_org.post(
        "/api/v1/organization/departments",
        json={
            "name": "IT",
            "code": "IT",
            "faculty_id": f_id,
        },
    )
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["code"] == "CS"  # mock


@pytest.mark.asyncio
async def test_create_department_faculty_not_found(client_org, mock_org_services):
    mock_org_services["faculty"].get.return_value = None
    f_id = str(uuid4())
    response = await client_org.post(
        "/api/v1/organization/departments",
        json={
            "name": "IT",
            "code": "IT",
            "faculty_id": f_id,
        },
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND
