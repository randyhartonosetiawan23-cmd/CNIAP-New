from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.deps import SessionDep
from app.domains.radius.services.dynamic_nas_service import dynamic_nas_service

router = APIRouter()


class AdoptRequest(BaseModel):
    ip_address: str
    secret: str | None = None


@router.post("/adopt", summary="Auto-Adopt NAS")
async def adopt_nas_endpoint(
    session: SessionDep,
    request: AdoptRequest,
) -> dict[str, Any]:
    """
    [DYNAMIC NAS] Try to auto-adopt a NAS based on IP.
    """
    try:
        nas = await dynamic_nas_service.try_adopt_nas(
            session, request.ip_address, request.secret
        )
        if not nas:
            return {"status": "ignored", "reason": "Already exists or policy denied"}

        return {"status": "adopted", "nas": nas.nasname, "id": nas.id}
    except Exception:
        # [SECURITY] Return graceful error instead of 500
        return {"status": "error", "message": "Adoption failed"}
