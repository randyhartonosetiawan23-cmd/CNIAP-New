from typing import TYPE_CHECKING

from sqlmodel import select

from app.domains.analytics.services.scoring_service import scoring_service
from app.domains.radius.models import Nas, NetworkEndpoint
from app.domains.topology.models.topology import Rack, Room, Site
from app.domains.topology.schemas.visual import (
    EdgeType,
    NodeType,
    TopologyEdge,
    TopologyGraph,
    TopologyNode,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


def _calculate_device_risk(z_host: dict) -> float:
    """
    Calculate device risk score based on Zabbix availability status.
    Uses scoring_service for standardized risk calculation.
    """
    # Device unavailable = high risk (95.0)
    # Device available = calculate based on factors
    if z_host.get("available") != "1":
        return 95.0  # Offline/unknown devices are high risk

    # For online devices, use scoring_service with default safe values
    result = scoring_service.calculate_risk_score(
        spoofing_events=0,  # Would need real data from security service
        rogue_devices=0,
        auth_failures_avg=0.0,
    )
    return result.score  # Returns 0-100 score (higher = safer)


class TopologyVisualService:
    async def get_graph(self, session: AsyncSession) -> TopologyGraph:
        """
        Build Topology Graph (Nodes & Edges) from database.
        Hierarchy: Site -> Room -> Rack -> Device (NAS)
        """
        nodes: list[TopologyNode] = []
        edges: list[TopologyEdge] = []

        # 1. Fetch Data (use execute() for AsyncSession compatibility)
        sites_result = await session.execute(select(Site))
        sites = sites_result.scalars().all()

        rooms_result = await session.execute(select(Room))
        rooms = rooms_result.scalars().all()

        racks_result = await session.execute(select(Rack))
        racks = racks_result.scalars().all()

        devices_result = await session.execute(select(Nas))
        devices = devices_result.scalars().all()

        endpoints_result = await session.execute(select(NetworkEndpoint))
        endpoints = endpoints_result.scalars().all()

        # 2. Build Nodes & Edges

        # --- SITES ---
        for site in sites:
            node_id = f"site:{site.id}"
            nodes.append(
                TopologyNode(
                    id=node_id,
                    type=NodeType.SITE,
                    label=site.name,
                    data={"code": site.code, "category": site.category},
                ),
            )

        # --- ROOMS ---
        for room in rooms:
            node_id = f"room:{room.id}"
            parent_id = f"site:{room.site_id}"
            nodes.append(
                TopologyNode(
                    id=node_id,
                    type=NodeType.ROOM,
                    label=room.name,
                    parent_id=parent_id,
                    data={"floor": room.floor_number, "function": room.function},
                ),
            )
            # Edge: Site -> Room
            edges.append(
                TopologyEdge(
                    id=f"edge:{parent_id}-{node_id}",
                    source=parent_id,
                    target=node_id,
                    type=EdgeType.CONTAINS,
                ),
            )

        # --- RACKS ---
        for rack in racks:
            node_id = f"rack:{rack.id}"
            parent_id = f"room:{rack.room_id}"
            nodes.append(
                TopologyNode(
                    id=node_id,
                    type=NodeType.RACK,
                    label=rack.name,
                    parent_id=parent_id,
                    data={"height": rack.height_units, "type": rack.type},
                ),
            )
            # Edge: Room -> Rack
            edges.append(
                TopologyEdge(
                    id=f"edge:{parent_id}-{node_id}",
                    source=parent_id,
                    target=node_id,
                    type=EdgeType.CONTAINS,
                ),
            )

        # --- DEVICES (NAS) ---
        for nas in devices:
            node_id = f"device:{nas.id}"
            # Determine Parent (Rack > Site > None)
            parent_id = None
            if nas.rack_id:
                parent_id = f"rack:{nas.rack_id}"
            elif nas.site_id:
                parent_id = f"site:{nas.site_id}"

            nodes.append(
                TopologyNode(
                    id=node_id,
                    type=NodeType.DEVICE,
                    label=nas.nasname,
                    parent_id=parent_id,
                    data={
                        "ip": nas.nasname,
                        "vendor": nas.type_,
                        "shortname": nas.shortname,
                    },
                ),
            )

            if parent_id:
                edges.append(
                    TopologyEdge(
                        id=f"edge:{parent_id}-{node_id}",
                        source=parent_id,
                        target=node_id,
                        type=EdgeType.CONTAINS,
                    ),
                )

        # --- ENDPOINTS (IoT/CCTV) ---
        for ep in endpoints:
            node_id = f"endpoint:{ep.id}"
            # Parent: NAS (Connected To) or Site (Location)
            parent_id = None
            edge_type = EdgeType.CONTAINS

            if ep.nas_id:
                parent_id = f"device:{ep.nas_id}"
                edge_type = EdgeType.CONNECTED  # Logical link
            elif ep.site_id:
                parent_id = f"site:{ep.site_id}"

            nodes.append(
                TopologyNode(
                    id=node_id,
                    type=NodeType.ENDPOINT,
                    label=ep.mac_address,
                    parent_id=parent_id if edge_type == EdgeType.CONTAINS else None,
                    data={"mac": ep.mac_address, "device_type": ep.auth_mode},
                ),
            )

            if parent_id:
                edges.append(
                    TopologyEdge(
                        id=f"edge:{parent_id}-{node_id}",
                        source=parent_id,
                        target=node_id,
                        type=edge_type,
                    ),
                )

        return TopologyGraph(nodes=nodes, edges=edges)

    async def get_enhanced_graph(self, session: AsyncSession) -> TopologyGraph:
        """
        [V2] Build Advanced Topology:
        - Base: Physical Topology (Site/Room/Rack/NAS)
        - Overlay: Zabbix Real-time Status & Inventory
        - Overlay: AI Risk Scores
        """
        from app.domains.observability.services.zabbix_service import zabbix_client

        # 1. Get Base Physical Graph
        graph = await self.get_graph(session)

        # 2. Fetch Zabbix Data (Parallelable in future)
        try:
            zabbix_hosts = await zabbix_client.get_hosts_extended()
        except Exception:
            # Fallback if Zabbix is down
            zabbix_hosts = []

        if not zabbix_hosts:
            # [STRICT] No Mock Data - Return clean graph if Zabbix is down
            return TopologyGraph(
                nodes=graph.nodes,
                edges=graph.edges,
                meta={
                    "is_demo": False,
                    "zabbix_status": "disconnected",
                    "error": "Zabbix Unavailable - No Real-time Overlay",
                },
            )

        # 3. Index Zabbix Hosts by IP
        zabbix_map = {}
        for h in zabbix_hosts:
            interfaces = h.get("interfaces", [])
            if interfaces:
                # Use primary IP
                ip = interfaces[0].get("ip")
                if ip:
                    zabbix_map[ip] = h

        # 4. Fetch Metrics for Online Hosts
        online_host_ids = [
            h["hostid"] for h in zabbix_hosts if h.get("available") == "1"
        ]
        metrics_map = {}
        if online_host_ids:
            # Keys for both SSH/Agent and Mikrotik/SNMP
            target_keys = [
                "system.cpu.load[all,avg1]",
                "system.resource.cpu-load",
                "icmppingsec",
            ]
            metrics_map = await zabbix_client.get_latest_metrics_bulk(
                online_host_ids,
                target_keys,
            )

        # 5. Enrich Existing Nodes
        existing_ips = set()
        for node in graph.nodes:
            if node.type == NodeType.DEVICE:
                ip = node.data.get("ip")
                if ip:
                    existing_ips.add(ip)
                    if ip in zabbix_map:
                        z_host = zabbix_map[ip]
                        inv = z_host.get("inventory", {})
                        hid = z_host["hostid"]

                        # Extract metrics from bulk map
                        host_metrics = metrics_map.get(hid, {})
                        cpu_val = (
                            host_metrics.get("system.cpu.load[all,avg1]")
                            or host_metrics.get("system.resource.cpu-load")
                            or 0.0
                        )
                        lat_val = host_metrics.get("icmppingsec") or 0.0

                        # Enrich Data
                        node.data.update(
                            {
                                "zabbix_id": hid,
                                "zabbix_status": z_host.get("available"),  # 1=Avail
                                "os": inv.get("os"),
                                "serial": inv.get("serialno_a"),
                                "vendor": inv.get("vendor") or node.data.get("vendor"),
                                "location": inv.get("location"),
                                "metrics": {
                                    "cpu": cpu_val,
                                    "latency": lat_val,
                                },
                                "risk_score": _calculate_device_risk(z_host),
                            },
                        )

                        # Apply Status Color
                        if z_host.get("available") == "1":
                            node.data["status_color"] = "green"
                        elif z_host.get("available") == "2":
                            node.data["status_color"] = "red"
                        else:
                            node.data["status_color"] = "gray"

        # 5. Add Discovered Devices (Zabbix Only)
        # These are devices monitored but not in CNIAP Inventory/Rack
        for ip, h in zabbix_map.items():
            if ip not in existing_ips:
                node_id = f"discovered:{h['hostid']}"
                inv = h.get("inventory", {})

                graph.nodes.append(
                    TopologyNode(
                        id=node_id,
                        type=NodeType.DEVICE,
                        label=h.get("name", ip),
                        data={
                            "ip": ip,
                            "is_discovered": True,
                            "zabbix_id": h["hostid"],
                            "vendor": inv.get("vendor", "Unknown"),
                            "os": inv.get("os"),
                            "status_color": (
                                "green" if h.get("available") == "1" else "red"
                            ),
                            "risk_score": 80.0,  # Default risk for unmanaged
                        },
                        # Parent defaults to None (Floating Node) or a "Discovered" Group
                        parent_id=None,
                    ),
                )

        return TopologyGraph(
            nodes=graph.nodes,
            edges=graph.edges,
            meta={
                "is_demo": False,
                "zabbix_status": "connected",
                "hosts_count": len(zabbix_map),
            },
        )

    def export_svg(self, graph: TopologyGraph) -> str:
        """
        Export topology graph to SVG format using simpler template approach.
        In a real scenario, this would use a graph layout library (like pygraphviz).
        """
        width = 1200
        height = 800

        # Simple Circle Layout for demo
        import math

        center_x, center_y = width / 2, height / 2
        radius = min(width, height) / 2 - 50

        node_count = len(graph.nodes)
        node_positions = {}

        svg_elements = []
        svg_elements.append(
            f'<svg width="{width}" height="{height}" xmlns="http://www.w3.org/2000/svg">',
        )
        svg_elements.append(
            "<style>.node { font-family: sans-serif; } .label { font-size: 10px; }</style>",
        )

        # Calculate positions
        for i, node in enumerate(graph.nodes):
            angle = 2 * math.pi * i / node_count if node_count > 0 else 0
            x = center_x + radius * math.cos(angle)
            y = center_y + radius * math.sin(angle)
            node_positions[node.id] = (x, y)

            color = "#3498db"  # Default blue
            if node.type == NodeType.SITE:
                color = "#e74c3c"
            elif node.type == NodeType.DEVICE:
                color = "#2ecc71"

            svg_elements.append(
                f'<circle cx="{x}" cy="{y}" r="20" fill="{color}" stroke="#fff" stroke-width="2" />',
            )
            svg_elements.append(
                f'<text x="{x}" y="{y + 30}" text-anchor="middle" class="label">{node.label}</text>',
            )

        # Draw edges
        for edge in graph.edges:
            if edge.source in node_positions and edge.target in node_positions:
                x1, y1 = node_positions[edge.source]
                x2, y2 = node_positions[edge.target]
                svg_elements.insert(
                    2,
                    f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#95a5a6" stroke-width="1" />',
                )

        svg_elements.append("</svg>")
        return "\n".join(svg_elements)


topology_visual_service = TopologyVisualService()
