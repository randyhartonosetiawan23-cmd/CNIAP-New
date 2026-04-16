from app.domains.radius import router


def test_debug_imports():
    assert hasattr(router, "nas_service")
    assert hasattr(router, "radius_service")
    assert hasattr(router, "audit_service")
    assert hasattr(router, "radius_coa_service")
