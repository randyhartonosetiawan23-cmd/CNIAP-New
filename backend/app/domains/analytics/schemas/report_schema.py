from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict


class ReportType(str, Enum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    CUSTOM = "custom"
    SLA = "sla"
    SECURITY = "security"
    VOUCHER = "voucher"
    CAPACITY = "capacity"
    USAGE = "usage"


class ReportFormat(str, Enum):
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
