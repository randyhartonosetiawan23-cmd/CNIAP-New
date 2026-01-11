# Pydantic V2 Validation

## 1. Why Pydantic?
Pydantic is the backbone of FastAPI. It handles **Parsing**, **Validation**, and **Schema Generation** (OpenAPI).

## 2. Validation Techniques

### A. Field Validators (`@field_validator`)
Used to validate a *single field*.
```python
from pydantic import BaseModel, field_validator

class UserCreate(BaseModel):
    username: str

    @field_validator('username')
    @classmethod
    def validate_username(cls, v: str) -> str:
        if "admin" in v.lower():
            raise ValueError("Username cannot contain 'admin'")
        return v
```

### B. Model Validators (`@model_validator`)
Used to validate *logic involving multiple fields* (e.g., Password matching).
```python
    @model_validator(mode='after')
    def check_passwords_match(self) -> Self:
        if self.password != self.confirm_password:
            raise ValueError('Passwords do not match')
        return self
```

## 3. Settings Management (`pydantic-settings`)
We never hardcode secrets. We use `BaseSettings` which reads from `.env` automatically.
```python
class Settings(BaseSettings):
    # If DB_URL is not in .env, this raises an error at startup (Fail Fast)
    DB_URL: str 
    
    model_config = SettingsConfigDict(env_file=".env")
```
