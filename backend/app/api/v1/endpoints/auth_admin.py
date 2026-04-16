"""
Admin authentication unlock endpoint.

[OWASP A07] Super Admin-only account unlock capability.
"""

from typing import TYPE_CHECKING, Annotated, Any
from app.api.deps import SessionDep, SuperUserDep

from fastapi import APIRouter, Body
from structlog import get_logger

from app.core.rate_limit import get_rate_limit_dependencies
from app.domains.identity.services.account_security_service import account_security


logger = get_logger("api.auth_admin")
router = APIRouter()


@router.post(
    "/unlock-account",
    response_model=dict[str, str],
    dependencies=[*get_rate_limit_dependencies("strict")],
)
async def unlock_account(
    email: Annotated[str, Body(embed=True)],
    current_user: SuperUserDep,
    session: SessionDep,
) -> Any:
    """
    [Super Admin] Unlock a locked account manually.

    Resets failed login count and lockout timer.
    """
    unlocked = await account_security.unlock_account(
        session=session,
        username=email,
        unlocked_by=current_user.email,
    )

    if not unlocked:
        logger.warning(
            "auth_admin.unlock.not_found_or_already_unlocked",
            email=email,
        )

    return {"status": "success", "message": f"Account {email} has been unlocked."}
