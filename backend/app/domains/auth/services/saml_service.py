from typing import Any

try:
    from onelogin.saml2.auth import OneLogin_Saml2_Auth
except ImportError:
    OneLogin_Saml2_Auth = None  # Handle missing dependency gracefully in development

from app.core.config import settings
from fastapi import Request


class SamlService:
    """
    SAML 2.0 Service Provider Implementation.
    Uses OneLogin's python3-saml library.
    """

    def __init__(self) -> None:
        if not settings.SAML_ENABLED:
            return

    @staticmethod
    def _build_saml_config() -> dict[str, Any]:
        """Convert pydantic settings to python3-saml config dict."""
        return {
            "strict": settings.SAML_STRICT_MODE,
            "debug": settings.SAML_DEBUG,
            "sp": {
                "entityId": settings.SAML_SP_ENTITY_ID,
                "assertionConsumerService": {
                    "url": settings.SAML_SP_ACS_URL,
                    "binding": "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST",
                },
                "singleLogoutService": {
                    "url": settings.SAML_SP_SLS_URL,
                    "binding": "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
                },
                "NameIDFormat": "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
                "x509cert": "",  # Optional: for signing requests
                "privateKey": "",
            },
            "idp": {
                "entityId": settings.SAML_IDP_ENTITY_ID or "",
                "singleSignOnService": {
                    "url": settings.SAML_IDP_SSO_URL or "",
                    "binding": "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
                },
                "singleLogoutService": {
                    "url": settings.SAML_IDP_SLO_URL or "",
                    "binding": "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
                },
                "x509cert": settings.SAML_IDP_CERT or "",
            },
        }

    @staticmethod
    async def prepare_login_request(request: Request) -> str:
        """
        Generates the SAML Login URL (AuthNRequest).
        """
        req_data = await SamlService._prepare_request_data(request)
        auth = OneLogin_Saml2_Auth(req_data, SamlService._build_saml_config())
        return auth.login()

    @staticmethod
    async def process_response(request: Request) -> dict[str, Any]:
        """
        Validates the SAML Response from IdP.
        Returns mapped user attributes if successful.
        """
        req_data = await SamlService._prepare_request_data(request)
        auth = OneLogin_Saml2_Auth(req_data, SamlService._build_saml_config())

        auth.process_response()
        errors = auth.get_errors()

        if errors:
            raise ValueError(
                f"SAML Error: {', '.join(errors)} - Reason: {auth.get_last_error_reason()}"
            )

        if not auth.is_authenticated():
            raise ValueError("SAML Authentication failed (not authenticated).")

        return {
            "attributes": auth.get_attributes(),
            "name_id": auth.get_nameid(),
            "session_index": auth.get_session_index(),
        }

    @staticmethod
    async def _prepare_request_data(request: Request) -> dict[str, Any]:
        """
        Prepares request dict required by python3-saml.
        FastAPI Request -> Dict
        """
        form_data = await request.form()
        return {
            "https": "on" if request.url.scheme == "https" else "off",
            "http_host": request.url.hostname,
            "server_port": request.url.port
            or (443 if request.url.scheme == "https" else 80),
            "script_name": request.url.path,
            "get_data": request.query_params,
            "post_data": form_data,
        }
