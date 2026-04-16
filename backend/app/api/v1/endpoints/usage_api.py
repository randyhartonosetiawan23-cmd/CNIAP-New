from datetime import UTC, datetime
from typing import TYPE_CHECKING, Annotated, Any
from app.api.deps import CurrentUserDep, SessionDep

from fastapi import APIRouter, Query

from app.domains.radius.services.radius_service import radius_service


router = APIRouter()


@router.get("/history/{username}", summary="Get User Usage History")
async def get_user_usage_history(
    username: str,
    session: SessionDep,
    current_user: CurrentUserDep,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    granularity: Annotated[str, Query(enum=["hour", "day", "week", "month"])] = "day",
) -> dict[str, Any]:
    """
    [HISTORY] Get usage logs (RadAcct aggregated) for a specific user.
    Useful for 'My Usage' page or Admin inspection.

    [SECURITY] Regular users can only access their own history.
    """
    from fastapi import HTTPException

    if not current_user.is_superuser and current_user.username != username:
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to view this user's usage history",
        )

    if not start_date:
        from datetime import timedelta

        start_date = datetime.now(tz=UTC) - timedelta(days=30)

    if not end_date:
        end_date = datetime.now(tz=UTC)

    summary = await radius_service.get_user_usage_timeseries(
        session,
        username=username,
        start=start_date,
        end=end_date,
        granularity=granularity,  # type: ignore
    )

    # Return as dict or schema
    return {
        "status": "success",
        "data": summary.model_dump(),
    }
