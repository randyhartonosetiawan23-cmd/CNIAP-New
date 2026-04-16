from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.radius.models import Nas, NetworkEndpoint
from app.domains.topology.models.topology import Rack, Room, Site
from app.domains.topology.schemas.visual import (
    EdgeType,
    NodeType,
    TopologyGraph,
    TopologyNode,
)
from app.domains.topology.services.visual_service import (
    TopologyVisualService,
    topology_visual_service,
)
from sqlalchemy.ext.asyncio import AsyncSession


class TestVisualService:
    @pytest.fixture
    def mock_session(self):
        session = AsyncMock(spec=AsyncSession)
        return session

    @pytest.mark.asyncio
    async def test_get_graph_basic_structure(self, mock_session):
        # Arrange - Mock Database Data
        site = Site(id=1, name="Site1", code="S1", category="Campus")
        room = Room(id=10, name="Room1", site_id=1, floor_number=1, function="Office")
        rack = Rack(id=100, name="Rack1", room_id=10, height_units=42, type="Open")
        nas = Nas(id=1000, nasname="NAS1", rack_id=100, type="Cisco", shortname="sw1")
        endpoint = NetworkEndpoint(id=5000, mac_address="aa:bb:cc", nas_id=1000)

        # Mock query results sequentially for the 5 calls in get_graph
        # order: Sites, Rooms, Racks, Devices, Endpoints
        def mock_scalars(data):
            mock_result = MagicMock()
            mock_result.scalars.return_value.all.return_value = data
            return mock_result

        mock_session.execute.side_effect = [
            mock_scalars([site]),  # Sites
            mock_scalars([room]),  # Rooms
            mock_scalars([rack]),  # Racks
            mock_scalars([nas]),  # Devices
            mock_scalars([endpoint]),  # Endpoints
        ]

        # Act
        graph = await topology_visual_service.get_graph(mock_session)

        # Assert
        assert len(graph.nodes) == 5
        assert len(graph.edges) == 4

        # Check Node Types
        types = [n.type for n in graph.nodes]
        assert NodeType.SITE in types
        assert NodeType.ROOM in types
        assert NodeType.RACK in types
        assert NodeType.DEVICE in types
        assert NodeType.ENDPOINT in types

        # Check Edges Connectivity
        # Site -> Room
        edge_site_room = next(
            e for e in graph.edges if e.source == "site:1" and e.target == "room:10"
        )
        assert edge_site_room.type == EdgeType.CONTAINS

        # Endpoint -> Device
        edge_dev_ep = next(
            e
            for e in graph.edges
            if e.source == "device:1000" and e.target == "endpoint:5000"
        )
        assert edge_dev_ep.type == EdgeType.CONNECTED

    @pytest.mark.asyncio
    @patch("app.domains.observability.services.zabbix_service.zabbix_client")
    async def test_get_enhanced_graph_zabbix_integration(
        self,
        mock_zabbix,
        mock_session,
    ):
        # Arrange - Base Graph
        # Let's mock get_graph internal call by patching the Class method or just mocking DB results again.
        # Patching get_graph is cleaner for unit testing get_enhanced_graph isolated logic.

        with patch.object(
            TopologyVisualService,
            "get_graph",
            new_callable=AsyncMock,
        ) as mock_get_graph:
            # Create a base graph
            base_node = TopologyNode(
                id="device:1",
                type=NodeType.DEVICE,
                label="Switch1",
                data={"ip": "192.168.1.1", "vendor": "Cisco"},
            )
            base_graph = TopologyGraph(nodes=[base_node], edges=[])
            mock_get_graph.return_value = base_graph

            # Mock Zabbix Data
            mock_zabbix.get_hosts_extended = AsyncMock(
                return_value=[
                    {
                        "hostid": "1001",
                        "available": "1",  # Online
                        "interfaces": [{"ip": "192.168.1.1"}],
                        "inventory": {"os": "IOS-XE", "serialno_a": "SN123"},
                        "name": "Switch1-Zabbix",
                    },
                    {
                        "hostid": "9999",
                        "available": "2",  # Offline
                        "interfaces": [{"ip": "10.0.0.99"}],
                        "inventory": {"vendor": "Unknown"},
                        "name": "Discovered-Device",
                    },
                ],
            )
            mock_zabbix.get_latest_metrics_bulk = AsyncMock(
                return_value={
                    "1001": {
                        "system.cpu.load[all,avg1]": 0.15,
                        "icmppingsec": 0.005,
                    },
                },
            )

            # Act
            enhanced_graph = await topology_visual_service.get_enhanced_graph(
                mock_session,
            )

            # Assert
            # 1. Check Enrichment of Existing Node
            device_node = next(n for n in enhanced_graph.nodes if n.id == "device:1")
            assert device_node.data["zabbix_id"] == "1001"
            assert device_node.data["status_color"] == "green"
            assert device_node.data["os"] == "IOS-XE"

            # 2. Check Discovery of New Node
            discovered_node = next(
                n for n in enhanced_graph.nodes if n.id == "discovered:9999"
            )
            assert discovered_node.data["ip"] == "10.0.0.99"
            assert discovered_node.data["status_color"] == "red"
            assert discovered_node.data["is_discovered"] is True

            assert enhanced_graph.meta["zabbix_status"] == "connected"

    @pytest.mark.asyncio
    @patch("app.domains.observability.services.zabbix_service.zabbix_client")
    async def test_get_enhanced_graph_zabbix_fail(self, mock_zabbix, mock_session):
        # Arrange
        with patch.object(
            TopologyVisualService,
            "get_graph",
            new_callable=AsyncMock,
        ) as mock_get_graph:
            mock_get_graph.return_value = TopologyGraph(nodes=[], edges=[])

            # Zabbix raises exception
            mock_zabbix.get_hosts_extended = AsyncMock(
                side_effect=Exception("Connection Error"),
            )

            # Act
            enhanced_graph = await topology_visual_service.get_enhanced_graph(
                mock_session,
            )

            # Assert
            assert enhanced_graph.meta["zabbix_status"] == "disconnected"
            assert "error" in enhanced_graph.meta

    def test_export_svg(self):
        # Arrange
        node = TopologyNode(id="n1", type=NodeType.SITE, label="Site A")
        graph = TopologyGraph(nodes=[node], edges=[])

        # Act
        svg_content = topology_visual_service.export_svg(graph)

        # Assert
        assert "<svg" in svg_content
        assert "Site A" in svg_content
        assert "circle" in svg_content
