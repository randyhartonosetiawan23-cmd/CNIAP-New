import pytest
from fastapi import FastAPI, APIRouter
from fastapi.testclient import TestClient
from app.core.exceptions import RateLimitExceeded, domain_error_handler
from app.core.responses import StandardJSONResponse

app = FastAPI()
app.add_exception_handler(RateLimitExceeded, domain_error_handler)

router = APIRouter()

@router.get("/test-rate-limit")
async def trigger_rate_limit():
    raise RateLimitExceeded(retry_after_seconds=60)

app.include_router(router)

client = TestClient(app)

def test_rate_limit_exceeded_format():
    """Verify that RateLimitExceeded returns a 429 status code with the correct JSON structure."""
    response = client.get("/test-rate-limit")
    assert response.status_code == 429
    
    data = response.json()
    assert "code" in data["meta"]
    assert data["meta"]["code"] == 429
    assert data["meta"]["type"] == "rate_limit"
    assert data["meta"]["retry_after_seconds"] == 60
    assert "Too many failed" in data["message"]
