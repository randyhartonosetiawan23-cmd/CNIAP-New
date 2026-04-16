from typing import TYPE_CHECKING, Any
from app.api.deps import SessionDep

import structlog
from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.domains.radius.services.dynamic_nas_service import dynamic_nas_service


logger = structlog.get_logger("app.api.dynamic_nas")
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
            session,
            request.ip_address,
            request.secret,
        )
        if not nas:
            return {"status": "ignored", "reason": "Already exists or policy denied"}

        return JSONResponse(
            content={"status": "adopted", "nas": nas.nasname, "id": nas.id},
            status_code=201,
        )
    except Exception:
        logger.exception("dynamic_nas.adopt.error", ip_address=request.ip_address)
        return {"status": "error", "message": "Adoption failed"}
