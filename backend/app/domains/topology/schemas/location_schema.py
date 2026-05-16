"""[SECURITY] User Location Schemas
[PII] Contains sensitive location data - handle with care per GDPR/CCPA.
"""

from datetime import datetime
from typing import TYPE_CHECKING

from pydantic import BaseModel, ConfigDict, Field

if TYPE_CHECKING:
    pass


class UserLocationBase(BaseModel):
    """[PII] Base schema for user location data."""

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    username: str = Field(..., description="User identifier.")
    mac_address: str = Field(..., description="Device MAC address.")
    ap_name: str = Field(..., description="Access Point name.")
    site_code: str | None = Field(default=None, description="Site location code.")
    room_name: str | None = Field(default=None, description="Room name.")
    ip_address: str = Field(..., description="Client IP address.")


class UserCurrentLocationResponse(UserLocationBase):
    """[PII] Current location response - real-time tracking data."""

    last_seen: datetime = Field(..., description="Last activity timestamp.")
    session_id: str = Field(..., description="RADIUS session ID.")

    model_config = ConfigDict(from_attributes=True)


class LocationHistoryResponse(BaseModel):
    """[PII] Historical location movement event."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    timestamp: datetime
    event_type: str = Field(..., description="Movement event type.")
    prev_site: str | None = Field(default=None, description="Previous site.")
    curr_site: str | None = Field(default=None, description="Current site.")
    curr_ap: str | None = Field(default=None, description="Current access point.")


# ==============================================================================
# GDPR COMPLIANCE (Articles 17, 20)
# ==============================================================================


class LocationExportRequest(BaseModel):
    """[GDPR Article 20] Data portability - export user's location history."""

    model_config = ConfigDict(extra="forbid")

    username: str = Field(..., description="User to export data for")
    from_date: datetime | None = Field(None, description="Start date for export")
    to_date: datetime | None = Field(None, description="End date for export")
    format: str = Field(default="json", pattern="^(json|csv)$")


class LocationDeleteRequest(BaseModel):
    """[GDPR Article 17] Right to erasure - delete/anonymize location data."""

    model_config = ConfigDict(extra="forbid")

    username: str = Field(..., description="User to delete data for")
    anonymize_only: bool = Field(
        default=True,
        description="If True, anonymize instead of hard delete (for analytics)",
    )
    confirm: bool = Field(..., description="Must be True to confirm deletion")


class LocationAnonymizeResponse(BaseModel):
    """Response for GDPR anonymization operations."""

    records_affected: int
    status: str = "completed"
    message: str | None = None
