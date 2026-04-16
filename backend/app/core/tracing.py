"""
OpenTelemetry Distributed Tracing Configuration
Initialize OpenTelemetry for backend API with Jaeger/Tempo export
"""

import logging
from typing import TYPE_CHECKING

from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.redis import RedisInstrumentor
from opentelemetry.instrumentation.requests import RequestsInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from opentelemetry.sdk.resources import SERVICE_NAME, SERVICE_VERSION, Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

from app.core.config import settings

if TYPE_CHECKING:
    from fastapi import FastAPI

logger = logging.getLogger(__name__)


def init_tracing(app: FastAPI) -> None:
    """Initialize OpenTelemetry tracing for the FastAPI application."""

    if not settings.OTEL_ENABLED:
        logger.info("OpenTelemetry tracing disabled")
        return

    # Create resource with service information
    resource = Resource(
        attributes={
            SERVICE_NAME: "cniap-backend",
            SERVICE_VERSION: settings.VERSION,
            "environment": settings.ENVIRONMENT,
            "deployment.region": settings.DEPLOYMENT_REGION or "unknown",
        },
    )

    # Create tracer provider
    tracer_provider = TracerProvider(resource=resource)

    # Configure OTLP exporter (Jaeger/Tempo)
    otlp_exporter = OTLPSpanExporter(
        endpoint=settings.OTEL_EXPORTER_OTLP_ENDPOINT,
        insecure=settings.OTEL_EXPORTER_OTLP_INSECURE,
    )

    # Add span processor
    tracer_provider.add_span_processor(BatchSpanProcessor(otlp_exporter))

    # Set global tracer provider
    trace.set_tracer_provider(tracer_provider)

    # Instrument FastAPI
    FastAPIInstrumentor.instrument_app(
        app,
        tracer_provider=tracer_provider,
        excluded_urls="health,metrics,docs,openapi.json",  # Don't trace these
    )

    # Instrument SQLAlchemy
    from app.core.database import engine

    SQLAlchemyInstrumentor().instrument(
        engine=engine,
        tracer_provider=tracer_provider,
    )

    # Instrument Redis
    RedisInstrumentor().instrument(
        tracer_provider=tracer_provider,
    )

    # Instrument requests library
    RequestsInstrumentor().instrument(
        tracer_provider=tracer_provider,
    )

    logger.info(
        "OpenTelemetry initialized: endpoint=%s",
        settings.OTEL_EXPORTER_OTLP_ENDPOINT,
    )


def get_current_span() -> trace.Span:
    """Get the current span for manual instrumentation."""
    return trace.get_current_span()


def add_span_attributes(**attributes: object) -> None:
    """Add custom attributes to the current span."""
    span = get_current_span()
    if span:
        for key, value in attributes.items():
            span.set_attribute(key, value)
