# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve Pydantic schema field types at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : OpenAPI metadata only; request and response JSON contracts unchanged.
# REF     : none

from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, ConfigDict


class ReportType(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    CUSTOM = "custom"
    SLA = "sla"
    SECURITY = "security"
    VOUCHER = "voucher"
    CAPACITY = "capacity"
    USAGE = "usage"


class ReportFormat(StrEnum):
    PDF = "pdf"
    CSV = "csv"
    HTML = "html"


class ReportRequest(BaseModel):
    report_type: ReportType
    format: ReportFormat = ReportFormat.PDF
    start_date: datetime
    end_date: datetime
    filters: dict[str, Any] = {}

    model_config = ConfigDict(from_attributes=True)


class ReportResult(BaseModel):
    filename: str
    content_type: str
    report_type: ReportType
    generated_at: datetime
    data: bytes  # Binary content (PDF/CSV)
