from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


class NodeType(str, Enum):
    SITE = "site"
    ROOM = "room"
    RACK = "rack"
    DEVICE = "device"  # NAS
    ENDPOINT = "endpoint"  # IoT/CCTV


class EdgeType(str, Enum):
    CONTAINS = "contains"  # Hierarchy (Site -> Room)
    CONNECTED = "connected"  # Logical/Physical link


class TopologyNode(BaseModel):
    id: str = Field(..., description="Unique Node ID (e.g., 'site:1', 'device:10')")
    type: NodeType
    label: str
    data: dict[str, Any] = Field(default_factory=dict)
    parent_id: str | None = None  # For grouping in frontend


class TopologyEdge(BaseModel):
    id: str = Field(..., description="Unique Edge ID")
    source: str
    target: str
    type: EdgeType = EdgeType.CONTAINS
    label: str | None = None


class TopologyGraph(BaseModel):
    nodes: list[TopologyNode]
    edges: list[TopologyEdge]
    meta: dict[str, Any] = Field(default_factory=dict)
