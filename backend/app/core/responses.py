import json
from typing import Any, TypeVar

from fastapi import status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

T = TypeVar("T")


class APIResponse[T](BaseModel):
    """
    Standard API Response envelope.
    """

    data: T | None = None
    meta: dict[str, Any] | None = None
    message: str | None = None


class SafeJSONResponse(JSONResponse):
    """
    JSONResponse that safely handles bytes by converting them to strings.
    """

    def render(self, content: Any) -> bytes:
        return json.dumps(
            content,
            ensure_ascii=False,
            allow_nan=False,
            indent=None,
            separators=(",", ":"),
            default=lambda x: x.decode("utf-8") if isinstance(x, bytes) else str(x),
        ).encode("utf-8")


class StandardJSONResponse(SafeJSONResponse):
    """
    Standard JSON Response with envelope.
    Autoloads content into 'data' if not already enveloped.
    """

    def __init__(
        self,
        content: Any = None,
        status_code: int = status.HTTP_200_OK,
        message: str | None = None,
        meta: dict[str, Any] | None = None,
        **kwargs: Any,
    ) -> None:
        response_data = {
            "data": content,
            "meta": meta or {},
            "message": message,
        }
        # Filter None values to keep response clean
        if message is None:
            del response_data["message"]
        if not meta:
            del response_data["meta"]

        super().__init__(content=response_data, status_code=status_code, **kwargs)
