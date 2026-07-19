"""AWX/Ansible Tower Schemas.

Pydantic models for AWX integration API.
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve AWX Pydantic field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : AWX OpenAPI metadata; JSON request/response contracts unchanged.
# REF     : none

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.domains.automation.services.awx_service import AWXJobStatus

# ==============================================================================
# REQUEST SCHEMAS
# ==============================================================================


class AWXJobTriggerRequest(BaseModel):
    """Request to trigger an AWX job from CNIAP UI."""

    template_id: int = Field(..., description="AWX job template ID")
    extra_vars: dict[str, Any] = Field(
        default_factory=dict,
        description="Extra variables to pass to playbook",
    )
    limit: str | None = Field(
        None,
        description="Ansible host pattern to limit execution",
    )
    tags: str | None = Field(
        None,
        description="Playbook tags to run",
    )

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "template_id": 1,
                "extra_vars": {"backup_type": "full"},
                "limit": "cisco_switches",
            },
        },
    )


class AWXBackupRequest(BaseModel):
    """Request to trigger config backup job."""

    device_pattern: str | None = Field(
        None,
        description="Device name or pattern (None = all devices)",
    )
    backup_type: str = Field(
        "running",
        description="Backup type: running, startup, or both",
    )


class AWXUpgradeRequest(BaseModel):
    """Request to trigger firmware upgrade job."""

    device_name: str = Field(..., description="Target device name")
    firmware_version: str = Field(..., description="Target firmware version")
    pre_check: bool = Field(True, description="Run pre-upgrade checks")
    post_check: bool = Field(True, description="Run post-upgrade verification")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "device_name": "core-sw-01",
                "firmware_version": "17.6.3",
                "pre_check": True,
                "post_check": True,
            },
        },
    )


# ==============================================================================
# RESPONSE SCHEMAS
# ==============================================================================


class AWXJobTemplateResponse(BaseModel):
    """Job template info response."""

    id: int
    name: str
    description: str | None = None
    playbook: str | None = None
    ask_variables_on_launch: bool = False
    ask_limit_on_launch: bool = False


class AWXJobLaunchResponse(BaseModel):
    """Response after launching a job."""

    job_id: int
    status: str
    message: str = "Job launched successfully"
    url: str | None = None
    created_at: datetime


class AWXJobStatusResponse(BaseModel):
    """Job status response."""

    job_id: int
    status: AWXJobStatus
    started: datetime | None = None
    finished: datetime | None = None
    elapsed: float | None = None
    failed: bool = False
    can_view_stdout: bool = False


class AWXJobHistoryItem(BaseModel):
    """Single job in history list."""

    job_id: int
    template_name: str
    status: AWXJobStatus
    started: datetime | None = None
    finished: datetime | None = None
    launched_by: str
    elapsed: float | None = None


class AWXJobHistoryResponse(BaseModel):
    """List of job history."""

    total: int
    jobs: list[AWXJobHistoryItem]


# ==============================================================================
# CALLBACK SCHEMAS
# ==============================================================================


class AWXCallbackPayload(BaseModel):
    """Payload received from AWX webhook callback.

    AWX sends this when a job completes.
    """

    id: int = Field(..., alias="job_id")
    name: str
    status: str
    started: datetime | None = None
    finished: datetime | None = None
    elapsed: float | None = None
    failed: bool = False
    hosts: dict[str, Any] = Field(default_factory=dict)

    model_config = ConfigDict(populate_by_name=True)


class AWXCallbackResponse(BaseModel):
    """Response to AWX callback."""

    received: bool = True
    job_id: int
    logged: bool = True
