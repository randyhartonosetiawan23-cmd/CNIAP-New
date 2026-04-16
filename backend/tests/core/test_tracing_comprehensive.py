"""
Comprehensive tests for app/core/tracing.py
Covers init_tracing with OTEL enabled/disabled, get_current_span, add_span_attributes.

NOTE: opentelemetry is not installed in test environment, so we mock sys.modules
before importing app.core.tracing.
"""

from __future__ import annotations

import sys
from unittest.mock import MagicMock, patch

# ---------------------------------------------------------------------------
# Inject opentelemetry mocks into sys.modules BEFORE importing tracing module
# ---------------------------------------------------------------------------
_otel_trace = MagicMock()
_otel_sdk_trace = MagicMock()
_otel_sdk_resources = MagicMock()
_otel_sdk_export = MagicMock()
_otel_exporter = MagicMock()
_otel_instr_fastapi = MagicMock()
_otel_instr_redis = MagicMock()
_otel_instr_requests = MagicMock()
_otel_instr_sqlalchemy = MagicMock()

_OTEL_MOCKS = {
    "opentelemetry": MagicMock(),
    "opentelemetry.trace": _otel_trace,
    "opentelemetry.sdk": MagicMock(),
    "opentelemetry.sdk.trace": _otel_sdk_trace,
    "opentelemetry.sdk.resources": _otel_sdk_resources,
    "opentelemetry.sdk.trace.export": _otel_sdk_export,
    "opentelemetry.exporter": MagicMock(),
    "opentelemetry.exporter.otlp": MagicMock(),
    "opentelemetry.exporter.otlp.proto": MagicMock(),
    "opentelemetry.exporter.otlp.proto.grpc": MagicMock(),
    "opentelemetry.exporter.otlp.proto.grpc.trace_exporter": _otel_exporter,
    "opentelemetry.instrumentation": MagicMock(),
    "opentelemetry.instrumentation.fastapi": _otel_instr_fastapi,
    "opentelemetry.instrumentation.redis": _otel_instr_redis,
    "opentelemetry.instrumentation.requests": _otel_instr_requests,
    "opentelemetry.instrumentation.sqlalchemy": _otel_instr_sqlalchemy,
}

# Inject into sys.modules
for _mod_name, _mod_mock in _OTEL_MOCKS.items():
    sys.modules.setdefault(_mod_name, _mod_mock)

# Remove cached tracing module so our mocks take effect
sys.modules.pop("app.core.tracing", None)


# =============================================================================
# init_tracing
# =============================================================================
class TestInitTracing:
    def test_tracing_disabled_when_otel_disabled(self):
        """When OTEL_ENABLED=False, init_tracing returns early without setup."""
        from app.core.tracing import init_tracing
        from fastapi import FastAPI

        app = FastAPI()
        with patch("app.core.tracing.settings") as mock_settings:
            mock_settings.OTEL_ENABLED = False
            init_tracing(app)  # Should not raise

    def test_tracing_enabled_sets_up_provider(self):
        """When OTEL_ENABLED=True, creates tracer provider and instruments."""
        from app.core.tracing import init_tracing
        from fastapi import FastAPI

        app = FastAPI()

        mock_provider = MagicMock()
        mock_exporter = MagicMock()
        mock_resource = MagicMock()
        mock_fastapiinst = MagicMock()
        mock_engine = MagicMock()

        with (
            patch("app.core.tracing.settings") as mock_settings,
            patch("app.core.tracing.TracerProvider", return_value=mock_provider),
            patch("app.core.tracing.OTLPSpanExporter", return_value=mock_exporter),
            patch("app.core.tracing.BatchSpanProcessor"),
            patch("app.core.tracing.trace") as mock_trace,
            patch("app.core.tracing.FastAPIInstrumentor", mock_fastapiinst),
            patch("app.core.tracing.SQLAlchemyInstrumentor"),
            patch("app.core.tracing.RedisInstrumentor"),
            patch("app.core.tracing.RequestsInstrumentor"),
            patch("app.core.tracing.Resource", return_value=mock_resource),
            patch.dict(
                "sys.modules",
                {"app.core.database": MagicMock(engine=mock_engine)},
            ),
        ):
            mock_settings.OTEL_ENABLED = True
            mock_settings.VERSION = "1.0.0"
            mock_settings.ENVIRONMENT = "test"
            mock_settings.DEPLOYMENT_REGION = "id-jkt"
            mock_settings.OTEL_EXPORTER_OTLP_ENDPOINT = "http://localhost:4317"
            mock_settings.OTEL_EXPORTER_OTLP_INSECURE = True

            init_tracing(app)

            mock_trace.set_tracer_provider.assert_called_once_with(mock_provider)


# =============================================================================
# get_current_span
# =============================================================================
class TestGetCurrentSpan:
    def test_returns_current_span(self):
        from app.core.tracing import get_current_span

        mock_span = MagicMock()
        with patch("app.core.tracing.trace") as mock_trace:
            mock_trace.get_current_span.return_value = mock_span
            result = get_current_span()
            assert result is mock_span


# =============================================================================
# add_span_attributes
# =============================================================================
class TestAddSpanAttributes:
    def test_adds_attributes_to_active_span(self):
        from app.core.tracing import add_span_attributes

        mock_span = MagicMock()
        with patch("app.core.tracing.trace") as mock_trace:
            mock_trace.get_current_span.return_value = mock_span
            add_span_attributes(key1="val1", key2=42)
            mock_span.set_attribute.assert_any_call("key1", "val1")
            mock_span.set_attribute.assert_any_call("key2", 42)

    def test_handles_no_span_gracefully(self):
        """If get_current_span returns None, should not crash."""
        from app.core.tracing import add_span_attributes

        with patch("app.core.tracing.get_current_span", return_value=None):
            add_span_attributes(key="value")  # Should not raise
