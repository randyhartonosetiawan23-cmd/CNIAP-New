from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field, field_validator


class UserImportRow(BaseModel):
    """
    Schema untuk validasi baris CSV import user.
    """

    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str | None = Field(default=None, min_length=8)
    full_name: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)

    # Optional Role/Group Mapping (String to ID logic handled in Service)
    role_slug: str | None = Field(
        default="user", description="Slug role (mis. 'admin', 'operator')"
    )

    @field_validator("username")
    @classmethod
    def validate_username(cls, v: str) -> str:
        if not v.replace("_", "").replace("-", "").isalnum():
            raise ValueError("Username must be alphanumeric (dash/underscore allowed)")
        return v.lower()


class ImportSummary(BaseModel):
    """
    Response summary hasil import.
    """

    total_rows: int
    success_count: int
    failed_count: int
    skipped_count: int = 0
    errors: list[dict[str, str]] = []  # List of {row: X, error: msg}
