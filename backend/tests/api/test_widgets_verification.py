
import pytest
from httpx import ASGITransport, AsyncClient
from app.main import app
from app.domains.analytics.services.widget_registry import widget_registry

@pytest.mark.asyncio
async def test_verify_new_widgets_registry():
    """Verify new widgets are in the registry."""
    widgets = widget_registry.list_widgets()
    ids = [w.id for w in widgets]
    
    assert "kpi_ai_threat_pulse" in ids
    assert "chart_rust_performance" in ids
    assert "list_user_risk_score" in ids
    
    defaults = widget_registry.get_defaults_for_dashboard()
    default_ids = [d["widget_id"] for d in defaults]
    
    assert "kpi_ai_threat_pulse" in default_ids
    assert "chart_rust_performance" in default_ids
    assert "list_user_risk_score" in default_ids
    print("\n[SUCCESS] Widgets registered and in default layout.")

if __name__ == "__main__":
    # This block allows manual running if needed, but we'll use pytest
    pass
