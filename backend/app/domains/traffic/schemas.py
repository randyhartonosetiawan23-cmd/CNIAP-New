from enum import StrEnum
from typing import TYPE_CHECKING

from pydantic import BaseModel

if TYPE_CHECKING:
    from datetime import datetime


class TrafficSourceType(StrEnum):
    DNS = "dns"
    NETFLOW = "netflow"


class TrafficRecord(BaseModel):
    timestamp: datetime
    source_ip: str
    destination_mm: str | None = None  # Domain or IP
    bytes: int | None = 0
    packets: int | None = 0
    protocol: str | None = "TCP"
    application: str | None = None  # e.g. "YouTube", "Netflix"


class TopDomainMetric(BaseModel):
    domain: str
    category: str | None = "Uncategorized"
    hits: int
    bytes: int | None = 0
    users_count: int  # Unique users accessing this


class TopTalkerMetric(BaseModel):
    ip: str
    username: str | None = "Unknown"
    mac: str | None = None
    bytes_total: int
    primary_app: str | None = None


class TrafficAnalyticsSummary(BaseModel):
    total_traffic_bytes: int
    active_users: int
    top_domains: list[TopDomainMetric]
    top_talkers: list[TopTalkerMetric]
