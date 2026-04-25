"""
Tests for identity/services/saml_service.py
Covers: SAML request preparation, Response validation (signatures/assertions).
"""

import sys
from unittest.mock import MagicMock, patch

# [SECURITY] Mock the onelogin dependency if it's not installed
mock_onelogin_auth_class = MagicMock()
mock_onelogin_module = MagicMock()
mock_onelogin_module.saml2.auth.OneLogin_Saml2_Auth = mock_onelogin_auth_class

# Initialize sys.modules for normal tests
sys.modules["onelogin"] = mock_onelogin_module
sys.modules["onelogin.saml2"] = mock_onelogin_module.saml2
sys.modules["onelogin.saml2.auth"] = mock_onelogin_module.saml2.auth

import pytest  # noqa: E402
from app.domains.identity.services.saml_service import SamlService  # noqa: E402
from fastapi import HTTPException, Request  # noqa: E402

# ==============================================================================
# HELPERS
# ==============================================================================


def create_mock_request(
    method="GET",
    scheme="https",
    host="localhost",
    path="/saml/acs",
    form_data=None,
):
    request = MagicMock(spec=Request)
    request.method = method
    request.url.scheme = scheme
    request.url.hostname = host
    request.url.path = path
    request.headers = {"host": host}
    request.query_params = {}

    async def get_form():
        return form_data or {}

    request.form = get_form
    return request


# ==============================================================================
# SAML SERVICE TESTS
# ==============================================================================


class TestSamlService:
    @pytest.mark.asyncio
    async def test_prepare_login_request_success(self):
        request = create_mock_request()

        # Mock OneLogin_Saml2_Auth
        mock_auth = MagicMock()
        mock_auth.login.return_value = "https://idp.com/sso?SAMLRequest=..."

        with patch("onelogin.saml2.auth.OneLogin_Saml2_Auth", return_value=mock_auth):
            sso_url = await SamlService.prepare_login_request(request)
            assert "https://idp.com/sso" in sso_url
            mock_auth.login.assert_called_once()

    @pytest.mark.asyncio
    async def test_process_response_success(self):
        # Mocking a POST request with SAMLResponse
        form_data = {"SAMLResponse": "valid_base64_blob"}
        request = create_mock_request(method="POST", form_data=form_data)

        mock_auth = MagicMock()
        mock_auth.get_errors.return_value = []
        mock_auth.is_authenticated.return_value = True
        mock_auth.get_attributes.return_value = {
            "email": ["user@test.com"],
            "groups": ["Admin"],
        }
        mock_auth.get_nameid.return_value = "user@test.com"
        mock_auth.get_settings.return_value.get_settings.return_value = {}

        with patch("onelogin.saml2.auth.OneLogin_Saml2_Auth", return_value=mock_auth):
            result = await SamlService.process_response(request)

            assert result["name_id"] == "user@test.com"
            assert "email" in result["attributes"]
            mock_auth.process_response.assert_called_once()

    @pytest.mark.asyncio
    async def test_process_response_validation_failed(self):
        request = create_mock_request(method="POST", form_data={"SAMLResponse": "bad"})

        mock_auth = MagicMock()
        mock_auth.get_errors.return_value = ["invalid_signature"]
        mock_auth.get_last_error_reason.return_value = "Signature validation failed"

        with patch("onelogin.saml2.auth.OneLogin_Saml2_Auth", return_value=mock_auth):
            with pytest.raises(HTTPException) as exc:
                await SamlService.process_response(request)
            assert exc.value.status_code == 401
            assert "validation failed" in exc.value.detail

    @pytest.mark.asyncio
    async def test_process_response_not_authenticated(self):
        request = create_mock_request(
            method="POST",
            form_data={"SAMLResponse": "valid_but_not_auth"},
        )

        mock_auth = MagicMock()
        mock_auth.get_errors.return_value = []
        mock_auth.is_authenticated.return_value = False

        with patch("onelogin.saml2.auth.OneLogin_Saml2_Auth", return_value=mock_auth):
            with pytest.raises(HTTPException) as exc:
                await SamlService.process_response(request)
            assert exc.value.status_code == 401
            assert "not authenticated" in exc.value.detail

    @pytest.mark.asyncio
    async def test_saml_dependency_missing(self):
        # Temporarily remove onelogin modules to trigger ImportError in _get_saml_auth
        with patch.dict(
            sys.modules,
            {"onelogin": None, "onelogin.saml2": None, "onelogin.saml2.auth": None},
        ):
            # Note: Python's 'import' will raise ImportError if sys.modules contains None for that key
            request = create_mock_request()
            with pytest.raises(HTTPException) as exc:
                await SamlService.prepare_login_request(request)
            assert exc.value.status_code == 501
            assert "is not installed" in exc.value.detail
