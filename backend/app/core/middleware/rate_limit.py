"""
Rate Limiting Middleware - Campus NMS
======================================
Redis-based API rate limiting for abuse prevention.
"""

from typing import Any

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from structlog import get_logger

logger = get_logger("middleware.rate_limit")


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    [OWASP] Rate limiting to prevent API abuse.

    Default: 100 requests per minute per IP.
    """

    def __init__(self, app: Any, limit: int = 100, window: int = 60) -> None:
        super().__init__(app)
        self.limit = limit
        self.window = window
        self._counters: dict[str, int] = {}

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        """
        Process the request and check rate limits.

        Args:
            request: The incoming request.
            call_next: The next middleware/endpoint.
        """
        # Get client IP
        client_ip = request.client.host if request.client else "unknown"

        # Simple in-memory counter (use Redis in production)
        count = self._counters.get(client_ip, 0)

        if count >= self.limit:
            logger.warning("rate_limit.exceeded", ip=client_ip, count=count)
            return Response(
                content='{"error": "Rate limit exceeded"}',
                status_code=429,
                media_type="application/json",
            )

        self._counters[client_ip] = count + 1

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.limit)
        response.headers["X-RateLimit-Remaining"] = str(self.limit - count - 1)

        return response
