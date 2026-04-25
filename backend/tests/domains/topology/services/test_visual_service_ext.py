from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.topology.schemas.visual import (
    EdgeType,
    NodeType,
    TopologyEdge,
    TopologyGraph,
    TopologyNode,
)
from app.domains.topology.services.visual_service import (
    _calculate_device_risk,
    topology_visual_service,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
async def test_calculate_device_risk_scenarios():
    """Test device risk calculation for both online and offline states."""
    # Offline
    assert _calculate_device_risk({"available": "0"}) == 95.0
    assert _calculate_device_risk({"available": "2"}) == 95.0

    # Online (Mocking scoring_service)
    with patch(
        "app.domains.analytics.services.scoring_service.scoring_service.calculate_risk_score",
    ) as m_score:
        m_score.return_value = AsyncMock(
            score=10.0,
        )  # Using AsyncMock as return value if needed, or MagicMock
        from types import SimpleNamespace

        m_score.return_value = SimpleNamespace(score=10.0)

        score = _calculate_device_risk({"available": "1"})
        assert score == 10.0


@pytest.mark.asyncio
async def test_export_svg_logic():
    """Test SVG export includes expected elements and calculates positions."""
    nodes = [
        TopologyNode(id="site:1", type=NodeType.SITE, label="Site A"),
        TopologyNode(id="device:1", type=NodeType.DEVICE, label="NAS A"),
    ]
    edges = [
        TopologyEdge(
            id="e1",
            source="site:1",
            target="device:1",
            type=EdgeType.CONTAINS,
        ),
    ]
    graph = TopologyGraph(nodes=nodes, edges=edges)

    svg = topology_visual_service.export_svg(graph)

    assert 'xmlns="http://www.w3.org/2000/svg"' in svg
    assert "<circle" in svg
    assert "Site A" in svg
    assert "<line" in svg  # Edge should be rendered


@pytest.mark.asyncio
async def test_get_enhanced_graph_no_zabbix_hosts(db_session: AsyncSession):
    """Test enhanced graph when Zabbix returns empty host list."""
    with patch(
        "app.domains.observability.services.zabbix_service.zabbix_client.get_hosts_extended",
        new_callable=AsyncMock,
    ) as m_z:
        m_z.return_value = []

        graph = await topology_visual_service.get_enhanced_graph(db_session)
        assert graph.meta["zabbix_status"] == "disconnected"
        assert "Zabbix Unavailable" in graph.meta["error"]


@pytest.mark.asyncio
async def test_get_graph_full_hierarchy(db_session: AsyncSession):
    """Test get_graph builds the correct hierarchy nodes and edges."""
    from app.domains.radius.models import Nas
    from app.domains.topology.models.topology import Rack, Room, Site

    # Create hierarchy
    site = Site(name="S1", code="S1")
    db_session.add(site)
    await db_session.commit()
    await db_session.refresh(site)

    room = Room(name="Room1", site_id=site.id)
    db_session.add(room)
    await db_session.commit()
    await db_session.refresh(room)

    rack = Rack(name="Rack1", room_id=room.id)
    db_session.add(rack)
    await db_session.commit()
    await db_session.refresh(rack)

    nas = Nas(nasname="1.1.1.1", shortname="N1", secret="s1", rack_id=rack.id)
    db_session.add(nas)
    await db_session.commit()

    graph = await topology_visual_service.get_graph(db_session)

    # Check nodes
    types = [n.type for n in graph.nodes]
    assert NodeType.SITE in types
    assert NodeType.ROOM in types
    assert NodeType.RACK in types
    assert NodeType.DEVICE in types

    # Check edges
    edge_types = [e.type for e in graph.edges]
    assert EdgeType.CONTAINS in edge_types
    assert len(graph.edges) >= 3  # Site -> Room, Room -> Rack, Rack -> Device
