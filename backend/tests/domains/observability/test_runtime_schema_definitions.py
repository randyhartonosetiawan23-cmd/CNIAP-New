# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for runtime-resolvable Pydantic schemas.
# REASON  : Pydantic 2.13 rejects schema field types hidden behind TYPE_CHECKING.
# IMPACT  : Schema validation only.
# REF     : none

import importlib
import inspect

import pytest
from pydantic import BaseModel

SCHEMA_MODULES = (
    "app.domains.academic.schemas.organization_schema",
    "app.domains.academic.schemas.profile_schema",
    "app.domains.identity.schemas.role_schema",
    "app.domains.ipam.schemas.ipam_schemas",
    "app.domains.analytics.schemas.analytics_schema",
    "app.domains.analytics.schemas.report_schema",
    "app.domains.automation.schemas.automation",
    "app.domains.billing.schemas.payment",
    "app.domains.hotspot.schemas.hotspot",
    "app.domains.identity.schemas.password_schema",
    "app.domains.identity.schemas.session_schema",
    "app.domains.identity.schemas.token_schema",
    "app.domains.radius.schemas.radius_usage_dimension",
    "app.domains.system.schemas.feature_schema",
    "app.domains.traffic.schemas",
)


@pytest.mark.parametrize("module_name", SCHEMA_MODULES)
def test_schema_models_generate_json_schema(module_name: str) -> None:
    """Every public Pydantic model must be usable by FastAPI OpenAPI generation."""
    module = importlib.import_module(module_name)
    for _, model in inspect.getmembers(module, inspect.isclass):
        if model.__module__ != module_name or not issubclass(model, BaseModel):
            continue
        assert model.model_json_schema()["type"] == "object"
