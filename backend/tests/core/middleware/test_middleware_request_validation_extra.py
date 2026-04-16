"""
Additional test to achieve 100% coverage - covering missing branch 197→201
Testing empty X-Forwarded-For list edge case
"""

from unittest.mock import AsyncMock, Mock

import pytest
from app.core.middleware.request_validation import ClientIPMiddleware
from fastapi import Request, Response
from starlette.datastructures import Headers


class TestClientIPMiddlewareEdgeCases:
    """Additional edge case tests for 100% coverage."""

    @pytest.fixture
    def middleware(self):
        """Create middleware instance."""
        from unittest.mock import MagicMock

        app = MagicMock()
        return ClientIPMiddleware(app)

    @pytest.fixture
    def call_next_mock(self):
        """Mock call_next function."""

        async def _call_next(request):
            return Response(status_code=200)

        return AsyncMock(side_effect=_call_next)

    async def test_x_forwarded_for_empty_after_split(self, middleware, call_next_mock):
        """Test X-Forwarded-For edge case: empty list after split (branch 197→201)."""
        request = Mock(spec=Request)
        # Edge case: X-Forwarded-For present but results in empty list after processing
        # This shouldn't happen in practice, but we need to cover the branch
        request.headers = Headers({"X-Forwarded-For": ""})
        request.client = Mock()
        request.client.host = "192.168.1.1"
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # Should fallback to direct connection IP since forwarded list is empty
        assert request.state.client_ip == "192.168.1.1"

    async def test_x_forwarded_for_whitespace_only(self, middleware, call_next_mock):
        """Test X-Forwarded-For with only whitespace."""
        request = Mock(spec=Request)
        request.headers = Headers({"X-Forwarded-For": "   ,  ,   "})
        request.client = Mock()
        request.client.host = "10.0.0.1"
        request.state = Mock()

        await middleware.dispatch(request, call_next_mock)

        # After stripping, should have empty strings, pick first one
        # This tests the edge case handling
        result_ip = request.state.client_ip
        # Should either be empty string or fallback to direct
        assert result_ip in ["", "10.0.0.1"]
