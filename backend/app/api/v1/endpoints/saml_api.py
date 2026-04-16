"""
SAML 2.0 SSO API Endpoints.

[SECURITY] OWASP A07 - Identification and Authentication Failures
[ENTERPRISE] Supports IdP-initiated and SP-initiated SSO flows.
"""

from datetime import timedelta
from typing import TYPE_CHECKING, Any

from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from structlog import get_logger

from app.core.config import settings
from app.domains.identity.schemas.token_schema import Token
from app.domains.identity.services.saml_service import SamlService
from app.domains.identity.services.session_service import session_service
from app.domains.identity.services.user_service import user_service
from app.security import manager as security

if TYPE_CHECKING:
    from app.api import deps

router = APIRouter()
logger = get_logger("api.saml")


@router.get("/login")
async def saml_login(request: Request) -> Any:
    """
    Initiates SAML SSO Login. Code 302 Redirect to IdP.
    """
    if not settings.SAML_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="SAML SSO is not enabled.",
        )

    auth_url = await SamlService.prepare_login_request(request)
    return RedirectResponse(auth_url)


@router.post("/callback")
async def saml_callback(
    request: Request,
    session: deps.SessionDep,
) -> Token:
    """
    ACS (Assertion Consumer Service) Endpoint.
    IdP POSTs the SAMLResponse here.

    [IMPLEMENTED] Complete SSO flow:
    1. Validate SAML Response
    2. Extract user attributes (email, name, groups)
    3. Lookup or create user (JIT Provisioning)
    4. Create session and issue JWT
    """
    if not settings.SAML_ENABLED:
        raise HTTPException(status_code=status.HTTP_501_NOT_IMPLEMENTED)

    try:
        # 1. Validate SAML Response and extract attributes
        saml_data = await SamlService.process_response(request)

        attributes = saml_data.get("attributes", {})
        name_id = saml_data.get("name_id")

        # 2. Extract user info from SAML attributes
        email = _extract_attribute(attributes, settings.SAML_ATTR_EMAIL) or name_id
        username = _extract_attribute(attributes, settings.SAML_ATTR_USERNAME) or email
        first_name = _extract_attribute(attributes, settings.SAML_ATTR_FIRSTNAME) or ""
        last_name = _extract_attribute(attributes, settings.SAML_ATTR_LASTNAME) or ""
        groups = (
            _extract_attribute(attributes, settings.SAML_ATTR_GROUPS, multi=True) or []
        )

        if not email:
            logger.error(
                "saml.callback.no_email",
                attributes=attributes,
                name_id=name_id,
            )
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="SAML response missing email attribute",
            )

        logger.info(
            "saml.callback.attributes_extracted",
            email=email,
            username=username,
            groups=groups,
        )

        # 3. Lookup or create user (JIT Provisioning)
        user = await user_service.get_by_email(session, email=email)

        if not user:
            # Create new user from SAML data
            logger.info("saml.jit_provisioning", email=email, username=username)

            # Determine role based on groups (if configured)
            role_slug = _map_groups_to_role(groups)

            user = await user_service.create_sso_user(
                session,
                email=email,
                username=username,
                first_name=first_name,
                last_name=last_name,
                role_slug=role_slug,
                sso_provider="saml",
                sso_id=name_id,
            )
            await session.commit()
            await session.refresh(user)

        # 4. Verify user is active
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is inactive",
            )

        if not user.public_id:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="User public_id is missing",
            )

        # 5. Create session and issue JWT
        client_ip = request.client.host if request.client else "unknown"
        user_agent = request.headers.get("user-agent")

        admin_session = await session_service.create_session(
            session,
            user=user,
            ip_address=client_ip,
            user_agent=user_agent,
            mfa_verified=True,  # SAML SSO bypasses MFA (IdP handles it)
        )

        access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

        logger.info(
            "saml.login.success",
            user_id=str(user.public_id),
            email=email,
            session_id=admin_session.token_id,
        )

        return Token(
            access_token=security.create_access_token(
                user.public_id,
                expires_delta=access_token_expires,
                jti=admin_session.token_id,
            ),
            token_type="bearer",  # nosec B106
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("saml.callback.error", error=str(e))
        raise HTTPException(status_code=400, detail=str(e)) from e


def _extract_attribute(
    attributes: dict[str, Any],
    key: str,
    multi: bool = False,
) -> str | list[str] | None:
    """
    Extract attribute from SAML response.
    SAML attributes are typically lists, so we extract first value or all.
    """
    value = attributes.get(key)
    if value is None:
        return None

    if isinstance(value, list):
        if multi:
            return value
        return value[0] if value else None

    return value


def _map_groups_to_role(groups: list[str]) -> str:
    """
    Map SAML groups to application roles.
    Default: 'user' if no specific mapping found.
    """
    # Example mapping - customize based on IdP group names
    group_role_map = {
        "Campus-Admins": "superadmin",
        "IT-Staff": "admin",
        "Network-Ops": "operator",
        "Faculty": "staff",
        "Students": "user",
    }

    for group in groups:
        if group in group_role_map:
            return group_role_map[group]

    return "user"  # Default role
