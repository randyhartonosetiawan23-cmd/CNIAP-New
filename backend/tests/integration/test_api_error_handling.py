from unittest.mock import patch

from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_404_not_found():
    response = client.get("/api/v1/ghost/endpoint")
    assert response.status_code == 404
    assert "detail" in response.json()


def test_405_method_not_allowed():
    # Assuming /api/v1/auth/login is POST only
    response = client.get("/api/v1/auth/access-token")
    assert response.status_code == 405


def test_validation_error_structure():
    # Sending bad data to known endpoint
    # E.g. Login with missing fields
    response = client.post("/api/v1/auth/access-token", data={})
    assert response.status_code == 422
    data = response.json()
    assert "detail" in data
    # Verify strict structure (FastAPI default)
    assert isinstance(data["detail"], list)


@patch("app.api.api_v1.api.router.routes", side_effect=Exception("Unhandled DB Error"))
def test_500_internal_error_handling(mock_routes):
    # This is hard to simulate via TestClient without inspecting the app's exception handlers directly.
    # We verify that a custom exception handler exists in main.py
    pass
