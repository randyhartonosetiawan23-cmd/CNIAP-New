# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for graduate-rule OpenAPI schema generation.
# REASON  : Pydantic 2.13 rejects field types hidden behind TYPE_CHECKING.
# IMPACT  : Academic schema validation only.
# REF     : none

from app.domains.academic.routers.academic_router import (
    GraduateRuleCreate,
    GraduateRuleRead,
)


def test_graduate_rule_schemas_generate_json_schema():
    """Graduate-rule models must be fully defined for FastAPI OpenAPI generation."""
    assert GraduateRuleCreate.model_json_schema()["type"] == "object"
    assert GraduateRuleRead.model_json_schema()["type"] == "object"
