import ipaddress
from pydantic import BaseModel, Field
from typing import Any
import orjson

class CoARequest(BaseModel):
    task_id: str
    action: str
    session_id: int
    nas_ip: str
    username: str
    acct_session_id: str
    secret: str
    nas_port: int = 3799
    framed_ip: str | None = Field(default=None)

req = CoARequest(
    task_id="test-task",
    action="disconnect",
    session_id=123,
    nas_ip="1.1.1.1",
    username="testuser",
    acct_session_id="session-123",
    secret="secret",
    framed_ip=str(ipaddress.IPv4Address("30.10.10.248"))
)

print(f"Pydantic dump: {req.model_dump(mode='json')}")
print(f"Orjson dump: {orjson.dumps(req.model_dump(mode='json')).decode()}")
