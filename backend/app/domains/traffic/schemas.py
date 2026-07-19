# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve traffic record timestamp field at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : Traffic schema metadata; traffic JSON contracts unchanged.
# REF     : none

from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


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
