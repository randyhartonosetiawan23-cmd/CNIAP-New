
import asyncio
from enum import StrEnum
from pydantic import BaseModel, Field, SecretStr, model_validator
from typing import Any

class NasType(StrEnum):
    MIKROTIK = "mikrotik"
    CISCO = "cisco"
    OTHER = "other"

class NasCreate(BaseModel):
    nasname: str
    shortname: str
    type_: str = Field(default=NasType.MIKROTIK, alias="type")
    secret: SecretStr | None = None

class NasRead(BaseModel):
    id: int
    nasname: str
    shortname: str
    type_: str = Field(alias="type")
    secret: str = "********"
    has_secret: bool = False

    @model_validator(mode="after")
    def compute_security_metadata(self) -> "NasRead":
        self.has_secret = bool(self.secret)
        self.secret = "********"
        return self

class Nas:
    def __init__(self, **kwargs):
        for k, v in kwargs.items():
            setattr(self, k, v)

async def test():
    # Simulate NasService.create
    nas_in = NasCreate(nasname="1.1.1.1", shortname="test", type="mikrotik", secret="secret123")
    
    # Simulate DB object
    nas = Nas(
        id=1,
        nasname=nas_in.nasname,
        shortname=nas_in.shortname,
        type_=NasType.MIKROTIK,  # Enum in DB model
        secret="secret123"       # String in DB model
    )
    
    print(f"NAS type_: {nas.type_} (type: {type(nas.type_)})")
    
    # Simulate NasRead.model_validate(nas)
    try:
        # NasRead expects 'type' (alias)
        # We need to provide 'type' if we use model_validate with a plain object
        # but SQLModel/Pydantic usually handles aliases.
        
        # Manually create dict for NasRead
        data = {
            "id": nas.id,
            "nasname": nas.nasname,
            "shortname": nas.shortname,
            "type": nas.type_,
            "secret": nas.secret
        }
        read = NasRead(**data)
        print("NasRead successful")
        print(f"Read type: {read.type_} (type: {type(read.type_)})")
    except Exception as e:
        print(f"NasRead failed: {e}")

if __name__ == "__main__":
    asyncio.run(test())
