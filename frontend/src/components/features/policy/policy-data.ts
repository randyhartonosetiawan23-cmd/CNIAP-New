import type { Node, Edge} from "reactflow";
import { MarkerType } from "reactflow";

// =============================================================================
// AVAILABLE NODES PALETTE
// =============================================================================

export const availableConditions = [
    { field: "Device-Type", label: "Device Type" },
    { field: "Device-Vendor", label: "Device Vendor" },
    { field: "User-Type", label: "User Type" },
    { field: "User-Domain", label: "User Domain" },
    { field: "User-Group", label: "User Group" },
    { field: "Session-Count", label: "Session Count" },
    { field: "Is-Guest", label: "Is Guest" },
    { field: "Time-Is-Holiday", label: "Is Holiday" },
    { field: "GeoIP-Country", label: "Country" },
    { field: "GeoIP-Is-VPN", label: "Is VPN" },
    { field: "ML-Risk-Score", label: "Risk Score" },
    { field: "src_ip", label: "Source IP" },
    { field: "dst_ip", label: "Destination IP" },
    { field: "dst_port", label: "Destination Port" },
];

export const availableOperators = [
    { value: "eq", label: "equals" },
    { value: "neq", label: "not equals" },
    { value: "in", label: "in list" },
    { value: "not_in", label: "not in list" },
    { value: "gt", label: "greater than" },
    { value: "lt", label: "less than" },
    { value: "ip_subnet", label: "in subnet" },
    { value: "contains", label: "contains" },
    { value: "regex", label: "matches regex" },
];

// =============================================================================
// INITIAL NODES FOR DEMO
// =============================================================================

export const initialNodes: Node[] = [
    {
        id: "condition-1",
        type: "condition",
        position: { x: 100, y: 50 },
        data: { field: "Device-Type", operator: "equals", value: "iot", label: "Device is IoT" },
    },
    {
        id: "condition-2",
        type: "condition",
        position: { x: 350, y: 50 },
        data: { field: "Time-Is-Holiday", operator: "equals", value: "false", label: "Not Holiday" },
    },
    {
        id: "logic-1",
        type: "logic",
        position: { x: 225, y: 180 },
        data: { operator: "AND" },
    },
    {
        id: "action-1",
        type: "action",
        position: { x: 200, y: 300 },
        data: { action: "deny", label: "DENY" },
    },
];

export const initialEdges: Edge[] = [
    {
        id: "e1",
        source: "condition-1",
        target: "logic-1",
        targetHandle: "a",
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: "#8b5cf6" },
    },
    {
        id: "e2",
        source: "condition-2",
        target: "logic-1",
        targetHandle: "b",
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: "#8b5cf6" },
    },
    {
        id: "e3",
        source: "logic-1",
        target: "action-1",
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: "#ef4444" },
    },
];
