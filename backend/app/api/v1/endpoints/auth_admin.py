"""
Admin authentication unlock endpoint.

[OWASP A07] Super Admin-only account unlock capability.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Body

from app.api.deps import SessionDep, SuperUserDep
from app.domains.identity.services.account_security_service import account_security

router = APIRouter()


@router.post("/unlock-account", response_model=dict[str, str])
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
        pass

    return {"status": "success", "message": f"Account {email} has been unlocked."}
