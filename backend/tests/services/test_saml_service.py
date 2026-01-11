from unittest.mock import MagicMock, patch

import pytest
from app.domains.auth.services.saml_service import SamlService
from fastapi import Request


@pytest.fixture
def mock_saml_auth():
    with patch("app.domains.auth.services.saml_service.OneLogin_Saml2_Auth") as mock:
        yield mock


@pytest.mark.asyncio
async def test_prepare_login_request(mock_saml_auth):
    # Setup
    mock_instance = mock_saml_auth.return_value
    mock_instance.login.return_value = "https://idp.example.com/login"

    # Mock Request
    request = MagicMock(spec=Request)
    request.url.scheme = "https"
    request.url.hostname = "campus-nms.politala.ac.id"
    request.url.port = 443
    request.url.path = "/auth/saml/login"
    request.query_params = {}
    request.query_params = {}

    # Mock form as awaitable
    async def mock_form():
        return {}

    request.form = mock_form

    # Execute
    url = await SamlService.prepare_login_request(request)

    # Verify
    assert url == "https://idp.example.com/login"
    mock_saml_auth.assert_called_once()


@pytest.mark.asyncio
async def test_process_response_success(mock_saml_auth):
    # Setup
    mock_instance = mock_saml_auth.return_value
    mock_instance.get_errors.return_value = []
    mock_instance.is_authenticated.return_value = True
    mock_instance.get_attributes.return_value = {
        "email": ["user@example.com"],
        "username": ["user123"],
    }
    mock_instance.get_nameid.return_value = "user@example.com"
    mock_instance.get_session_index.return_value = "session_idx_123"

    # Mock Request
    request = MagicMock(spec=Request)
    request.url.scheme = "https"
    request.url.hostname = "campus-nms.politala.ac.id"
    request.url.port = 443
    request.url.path = "/auth/saml/callback"
    request.query_params = {}
    request.query_params = {}

    # Mock form as awaitable
    async def mock_form():
        return {"SAMLResponse": "dummy_response"}

    request.form = mock_form

    # Execute
    result = await SamlService.process_response(request)

    # Verify
    assert result["name_id"] == "user@example.com"
    assert result["attributes"]["email"] == ["user@example.com"]
    mock_instance.process_response.assert_called_once()
