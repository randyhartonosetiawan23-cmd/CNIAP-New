import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.api.deps import get_session
from fastapi import status
from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client_saml():
    from app.main import app

    async def get_mock_session():
        yield AsyncMock()

    app.dependency_overrides[get_session] = get_mock_session
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://localhost") as client:
        yield client
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_saml_login_disabled(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", False):
        response = await client_saml.get("/api/v1/auth/saml/login")
        assert response.status_code == status.HTTP_501_NOT_IMPLEMENTED


@pytest.mark.asyncio
async def test_saml_login_enabled(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", True):
        with patch(
            "app.domains.identity.services.saml_service.SamlService.prepare_login_request",
            new_callable=AsyncMock,
        ) as mock_prep:
            mock_prep.return_value = "http://idp.example.com/login"
            response = await client_saml.get(
                "/api/v1/auth/saml/login",
                follow_redirects=False,
            )
            assert response.status_code == status.HTTP_307_TEMPORARY_REDIRECT
            assert response.headers["location"] == "http://idp.example.com/login"


@pytest.mark.asyncio
async def test_saml_callback_disabled(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", False):
        response = await client_saml.post("/api/v1/auth/saml/callback")
        assert response.status_code == status.HTTP_501_NOT_IMPLEMENTED


@pytest.mark.asyncio
async def test_saml_callback_success_existing_user(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", True):
        with patch(
            "app.domains.identity.services.saml_service.SamlService.process_response",
            new_callable=AsyncMock,
        ) as mock_process:
            # Mock SAML Response
            mock_process.return_value = {
                "attributes": {
                    "email": ["user@test.com"],
                    "username": ["testuser"],
                    "groups": ["Admins"],
                },
                "name_id": "testuser",
            }

            with patch(
                "app.domains.identity.services.user_service.user_service.get_by_email",
                new_callable=AsyncMock,
            ) as mock_get_user:
                # Mock Existing User
                mock_user = MagicMock()
                mock_user.id = 1
                mock_user.public_id = uuid.uuid4()
                mock_user.is_active = True
                mock_get_user.return_value = mock_user

                with patch(
                    "app.domains.identity.services.session_service.session_service.create_session",
                    new_callable=AsyncMock,
                ) as mock_session:
                    mock_session.return_value = MagicMock(token_id="session_123")

                    with patch(
                        "app.security.manager.create_access_token",
                        return_value="jwt_token",
                    ):
                        response = await client_saml.post("/api/v1/auth/saml/callback")
                        assert response.status_code == status.HTTP_200_OK
                        assert response.json()["access_token"] == "jwt_token"


@pytest.mark.asyncio
async def test_saml_callback_success_jit_provisioning(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", True):
        with patch(
            "app.domains.identity.services.saml_service.SamlService.process_response",
            new_callable=AsyncMock,
        ) as mock_process:
            mock_process.return_value = {
                "attributes": {"email": ["new@test.com"]},
                "name_id": "newuser",
            }

            with patch(
                "app.domains.identity.services.user_service.user_service.get_by_email",
                new_callable=AsyncMock,
            ) as mock_get_user:
                mock_get_user.return_value = None  # User not found

                with patch(
                    "app.domains.identity.services.user_service.user_service.create_sso_user",
                    new_callable=AsyncMock,
                ) as mock_create:
                    mock_new_user = MagicMock()
                    mock_new_user.is_active = True
                    mock_new_user.public_id = uuid.uuid4()
                    mock_create.return_value = mock_new_user

                    with patch(
                        "app.domains.identity.services.session_service.session_service.create_session",
                        new_callable=AsyncMock,
                    ) as mock_session:
                        mock_session.return_value = MagicMock(token_id="session_123")
                        with patch(
                            "app.security.manager.create_access_token",
                            return_value="jwt_token",
                        ):
                            response = await client_saml.post(
                                "/api/v1/auth/saml/callback",
                            )
                            assert response.status_code == status.HTTP_200_OK
                            mock_create.assert_called_once()


@pytest.mark.asyncio
async def test_saml_callback_missing_email(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", True):
        with patch(
            "app.domains.identity.services.saml_service.SamlService.process_response",
            new_callable=AsyncMock,
        ) as mock_process:
            mock_process.return_value = {
                "attributes": {},  # No email
                "name_id": None,
            }
            response = await client_saml.post("/api/v1/auth/saml/callback")
            assert response.status_code == status.HTTP_400_BAD_REQUEST
            assert "missing email" in response.json()["message"]


@pytest.mark.asyncio
async def test_saml_callback_inactive_user(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", True):
        with patch(
            "app.domains.identity.services.saml_service.SamlService.process_response",
            new_callable=AsyncMock,
        ) as mock_process:
            mock_process.return_value = {
                "attributes": {"email": ["banned@test.com"]},
                "name_id": "banned",
            }
            with patch(
                "app.domains.identity.services.user_service.user_service.get_by_email",
                new_callable=AsyncMock,
            ) as mock_get:
                mock_user = MagicMock()
                mock_user.is_active = False  # Banned
                mock_get.return_value = mock_user

                response = await client_saml.post("/api/v1/auth/saml/callback")
                assert response.status_code == status.HTTP_403_FORBIDDEN


@pytest.mark.asyncio
async def test_saml_callback_processing_error(client_saml):
    with patch("app.core.config.settings.SAML_ENABLED", True):
        with patch(
            "app.domains.identity.services.saml_service.SamlService.process_response",
            side_effect=Exception("SAML Invalid"),
        ):
            response = await client_saml.post("/api/v1/auth/saml/callback")
            assert response.status_code == status.HTTP_400_BAD_REQUEST
            assert "SAML Invalid" in response.json()["message"]
