# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add application-wide OpenAPI schema regression coverage.
# REASON  : Pydantic 2.13 exposes unresolved runtime annotations during schema generation.
# IMPACT  : API metadata validation only.
# REF     : none


def test_openapi_schema_is_generated() -> None:
    """Every registered FastAPI route must produce an OpenAPI schema."""
    from app.main import app

    schema = app.openapi()

    assert schema["openapi"]
    assert schema["paths"]
