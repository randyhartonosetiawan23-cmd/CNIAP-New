"""
NetFlow/IPFIX Logging Models.
"""

from typing import TYPE_CHECKING

from sqlalchemy import (
    BigInteger,
    Column,
    DateTime,
    Index,
    Integer,
    String,
)
from sqlmodel import Field, SQLModel

if TYPE_CHECKING:
    from datetime import datetime


class NetFlowLog(SQLModel, table=True):
    """
    [RAW] Log NetFlow/IPFIX dari Rust Collector (UDP 2055).

    Retention Policy: 3-7 hari (Very High Volume).
    Digunakan untuk traffic analysis, security forensics, dan anomaly detection.
    """

    __tablename__ = "traffic_netflow_logs"
    __table_args__ = (
        Index("ix_netflow_timestamp", "timestamp", postgresql_using="brin"),
        Index("ix_netflow_src_ip", "src_ip"),
        Index("ix_netflow_dst_ip", "dst_ip"),
        Index("ix_netflow_protocol", "protocol"),
    )

    id: int | None = Field(default=None, primary_key=True)

    timestamp: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True),
        description="Time flow was exported",
    )

    src_ip: str = Field(
        sa_column=Column(String(45), nullable=False),
        description="Source IP Address",
    )

    dst_ip: str = Field(
        sa_column=Column(String(45), nullable=False),
        description="Destination IP Address",
    )

    src_port: int = Field(sa_column=Column(Integer, nullable=False))
    dst_port: int = Field(sa_column=Column(Integer, nullable=False))

    protocol: int = Field(
        sa_column=Column(Integer, nullable=False),
        description="IP Protocol (6=TCP, 17=UDP, etc)",
    )

    tcp_flags: int = Field(
        default=0,
        sa_column=Column(Integer, nullable=False),
        description="Cumulative TCP Flags",
    )

    # Metrics
    packet_count: int = Field(default=0, sa_column=Column(BigInteger, nullable=False))
    byte_count: int = Field(default=0, sa_column=Column(BigInteger, nullable=False))

    # Optional
    flow_version: int = Field(default=5, description="NetFlow Version (5, 9, 10)")
