"""DNS Logging & Analytics Models.
"""

from datetime import datetime

from pydantic import ConfigDict
from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    Integer,
    String,
    Text,
)
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    """Helper for default factory."""
    from datetime import UTC

    return datetime.now(UTC)


class DNSQueryLog(SQLModel, table=True):
    """[RAW] Log Query DNS dari Syslog (MikroTik/Pi-hole).

    Retention Policy: 7-14 hari (High Volume).
    Digunakan untuk troubleshooting dan deep dive analysis.
    """

    __tablename__ = "traffic_dns_logs"
    __table_args__ = (
        Index("ix_dns_log_timestamp", "timestamp", postgresql_using="brin"),
        Index("ix_dns_log_client_ip", "client_ip"),
        Index("ix_dns_log_domain", "domain"),
    )

    id: int | None = Field(default=None, primary_key=True)

    timestamp: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True),
        description="Waktu query dicatat (dari syslog/server time)",
    )

    nas_ip: str | None = Field(
        default=None,
        sa_column=Column(String(45), nullable=True),
        description="NAS/exporter IP that emitted the DNS telemetry.",
    )

    client_ip: str = Field(
        sa_column=Column(String(45), nullable=False),
        description="IP Address Client yang melakukan query",
    )

    domain: str = Field(
        sa_column=Column(Text, nullable=False),
        description="Domain yang di-query (FQDN)",
    )

    query_type: str | None = Field(
        default="A",
        sa_column=Column(String(10), nullable=True),
        description="Type Record (A, AAAA, CNAME, etc)",
    )

    # Metadata tambahan dari syslog (opsional)
    syslog_facility: int | None = Field(default=None)
    syslog_severity: int | None = Field(default=None)


class DNSTopDomainsHourly(SQLModel, table=True):
    """[AGGREGATED] Statistik Top Domain per Jam.

    Retention Policy: 1-2 tahun.
    Digunakan untuk dashboard jangka panjang.
    """

    __tablename__ = "traffic_dns_hourly"
    __table_args__ = (
        Index("ix_dns_hourly_ts", "hour"),
        Index("ix_dns_hourly_domain", "domain"),
    )

    id: int | None = Field(default=None, primary_key=True)

    hour: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="Timestamp awal jam (truncate ke jam)",
    )

    domain: str = Field(sa_column=Column(Text, nullable=False))

    category: str | None = Field(
        default="Uncategorized",
        sa_column=Column(String(50), nullable=True),
    )

    hit_count: int = Field(default=0, sa_column=Column(BigInteger, nullable=False))

    unique_clients: int = Field(
        default=0,
        sa_column=Column(Integer, nullable=False),
        description="Jumlah unik IP yang akses domain ini dalam jam tsb",
    )

    bytes_estimate: int | None = Field(
        default=0,
        sa_column=Column(BigInteger, nullable=True),
        description="Estimasi bandwidth (jika ada data size)",
    )

    model_config = ConfigDict(from_attributes=True)
