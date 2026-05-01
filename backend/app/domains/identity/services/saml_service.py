"""SAML Service Layer.
Handles SAML 2.0 protocol interactions using python3-saml (OneLogin).

[SECURITY] OWASP A07 - Identification and Authentication Failures
This service MUST perform real cryptographic validation of SAML assertions.
Never return hardcoded/fake authentication data.
"""

from typing import Any

from fastapi import HTTPException, Request, status
from structlog import get_logger

from app.core.config import settings

logger = get_logger("service.saml")


def _get_saml_auth(request: Request) -> Any:
    """Initialize OneLogin SAML Auth object from request.

    Requires python3-saml to be installed and SAML_* settings
    to be properly configured (IDP metadata, SP cert/key, etc.).
    """
    try:
        from onelogin.saml2.auth import (
            OneLogin_Saml2_Auth,  # type: ignore[import-untyped]
        )
    except ImportError as exc:
        logger.exception(
            "saml.dependency_missing",
            detail="python3-saml is not installed. Run: uv add python3-saml",
        )
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=(
                "SAML SSO is enabled but the required library (python3-saml) "
                "is not installed. Contact the administrator."
            ),
        ) from exc

    # Build the request dict expected by python3-saml
    # [SECURITY] Check X-Forwarded-Proto for proxy-terminated HTTPS
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    url_data = {
        "https": "on" if is_https else "off",
        "http_host": request.headers.get("host", request.url.hostname or "localhost"),
        "script_name": request.url.path,
        "get_data": dict(request.query_params),
        "post_data": {},  # populated in process_response
    }

    saml_settings = {
        "strict": settings.SAML_STRICT_MODE,
        "debug": settings.DEBUG,
        "sp": {
            "entityId": settings.SAML_SP_ENTITY_ID,
            "assertionConsumerService": {
                "url": settings.SAML_SP_ACS_URL,
                "binding": "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST",
            },
            "x509cert": settings.SAML_SP_CERT,
            "privateKey": settings.SAML_SP_KEY,
        },
        "idp": {
            "entityId": settings.SAML_IDP_ENTITY_ID,
            "singleSignOnService": {
                "url": settings.SAML_IDP_SSO_URL,
                "binding": "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
            },
            "x509cert": settings.SAML_IDP_CERT,
        },
        "security": {
            "authnRequestsSigned": True,
            "wantAssertionsSigned": True,
            "wantAssertionsEncrypted": False,
            "wantNameIdEncrypted": False,
            "signatureAlgorithm": "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
            "digestAlgorithm": "http://www.w3.org/2001/04/xmlenc#sha256",
        },
    }

    return OneLogin_Saml2_Auth(url_data, saml_settings)


class SamlService:
    @staticmethod
    async def prepare_login_request(request: Request) -> str:
        """Prepare SAML AuthN Request URL.
        Returns the IdP SSO URL with signed AuthnRequest parameters.
        """
        auth = _get_saml_auth(request)
        sso_url: str = auth.login()
        logger.info("saml.login_request.prepared", sso_url=sso_url)
        return sso_url

    @staticmethod
    async def process_response(request: Request) -> dict[str, Any]:
        """Process and cryptographically validate the SAML Response from the IdP.
        Extracts user attributes after signature/assertion verification.

        Raises HTTPException on validation failure.
        """
        auth = _get_saml_auth(request)

        # Read the POST body (SAMLResponse)
        form_data = await request.form()
        auth.get_settings().get_sp_data()  # Trigger validation internals

        # python3-saml expects post_data in its request dict;
        # we must re-initialise with the real POST payload.
        url_data = {
            "https": "on" if request.url.scheme == "https" else "off",
            "http_host": request.headers.get(
                "host",
                request.url.hostname or "localhost",
            ),
            "script_name": request.url.path,
            "get_data": dict(request.query_params),
            "post_data": dict(form_data),
        }

        from onelogin.saml2.auth import (
            OneLogin_Saml2_Auth,  # type: ignore[import-untyped]
        )

        saml_settings = auth.get_settings().get_settings()
        auth = OneLogin_Saml2_Auth(url_data, saml_settings)
        auth.process_response()

        errors = auth.get_errors()
        if errors:
            error_reason = auth.get_last_error_reason() or "; ".join(errors)
            logger.error(
                "saml.response.validation_failed",
                errors=errors,
                reason=error_reason,
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"SAML response validation failed: {error_reason}",
            )

        if not auth.is_authenticated():
            logger.error("saml.response.not_authenticated")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="SAML authentication failed: user not authenticated",
            )

        attributes = auth.get_attributes()
        name_id = auth.get_nameid()

        logger.info(
            "saml.response.success",
            name_id=name_id,
            attribute_keys=list(attributes.keys()),
        )

        return {
            "attributes": attributes,
            "name_id": name_id,
        }
