from typing import Any, TypeVar

import orjson
from fastapi import status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

T = TypeVar("T")


class APIResponse[T](BaseModel):
    """Standard API Response envelope."""

    data: T | None = None
    status: str = "success"
    meta: dict[str, Any] | None = None
    message: str | None = None


class APIError(BaseModel):
    """Standard API Error envelope."""

    detail: str
    code: str | None = None
    meta: dict[str, Any] | None = None


class SafeJSONResponse(JSONResponse):
    """JSONResponse that safely handles bytes by converting them to strings."""

    def render(self, content: Any) -> bytes:
        return orjson.dumps(
            content,
            option=orjson.OPT_NON_STR_KEYS | orjson.OPT_SERIALIZE_NUMPY,
            default=lambda x: x.decode("utf-8") if isinstance(x, bytes) else str(x),
        )


class StandardJSONResponse(SafeJSONResponse):
    """Standard JSON Response with envelope.
    Auto-sets status='error' for 4xx/5xx responses.
    """

    def __init__(
        self,
        content: Any = None,
        status_code: int = status.HTTP_200_OK,
        message: str | None = None,
        meta: dict[str, Any] | None = None,
        **kwargs: Any,
    ) -> None:
        is_error = status_code >= 400
        response_data = {"status": "error" if is_error else "success"}

        if is_error:
            response_data["detail"] = message or "An error occurred"
            if content is not None:
                response_data["data"] = content
        else:
            response_data["data"] = content
            if message is not None:
                response_data["message"] = message

        if meta is not None:
            response_data["meta"] = meta

        super().__init__(content=response_data, status_code=status_code, **kwargs)
