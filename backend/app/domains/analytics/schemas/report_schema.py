from enum import StrEnum
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel, ConfigDict

if TYPE_CHECKING:
    from datetime import datetime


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
