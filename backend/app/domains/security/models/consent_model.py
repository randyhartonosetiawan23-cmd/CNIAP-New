import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime
from sqlmodel import Field, SQLModel


class ConsentTracking(SQLModel, table=True):
    __tablename__ = "security_consent_logs"

    id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True, index=True)
    user_id: str = Field(index=True, description="User who consented")
    consent_type: str = Field(
        index=True,
        description="terms_of_service, cookie_policy, etc.",
    )
    version: str = Field(default="1.0", description="Document version consented to")
    granted_at: datetime = Field(
        default_factory=datetime.utcnow,
        sa_column=Column(DateTime(timezone=True), nullable=False),
    )
    ip_address: str | None = Field(default=None)
    user_agent: str | None = Field(default=None)
    revoked_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True)),
    )
