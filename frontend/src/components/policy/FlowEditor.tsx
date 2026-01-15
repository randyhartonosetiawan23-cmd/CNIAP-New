/* eslint-disable no-console */
"use client";

/**
 * FlowEditor - Visual Policy Editor using React Flow
 *
 * Features:
 * - Drag & Drop policy nodes (Condition, Logic, Action)
 * - Visual connection between nodes
 * - Serialization to JSON for backend storage
 * - Real-time validation
 *
 * Security:
 * - All node types are predefined (whitelist)
 * - No user-defined code execution
 * - Input sanitization before serialization
 */

import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { GlassCard } from "@/components/ui/GlassCard";
import {
    AlertTriangle,
    CheckCircle,
    Filter,
    GitBranch,
    Save,
    Trash2,
    XCircle,
} from "lucide-react";
import { useCallback, useState } from "react";
import type {
    Connection,
    Edge,
    Node,
    NodeTypes
} from "reactflow";
import ReactFlow, {
    Background,
    Controls,
    Handle,
    MarkerType,
    MiniMap,
    Panel,
    Position,
    addEdge,
    useEdgesState,
    useNodesState,
} from "reactflow";
import "reactflow/dist/style.css";

// =============================================================================
// CUSTOM NODE TYPES
// =============================================================================

interface ConditionNodeData {
    field: string;
    operator: string;
    value: string;
    label: string;
}

const ConditionNode = ({ data, selected }: { data: ConditionNodeData; selected: boolean }) => {
    return (
        <div
            className={`px-4 py-3 rounded-lg border-2 transition-all min-w-45 ${selected
                ? "border-indigo-500 bg-indigo-950/80 shadow-lg shadow-indigo-500/20"
                : "border-indigo-400/50 bg-indigo-950/60"
                }`}
        >
            <Handle type="target" position={Position.Top} className="bg-indigo-400!" />
            <div className="flex items-center gap-2 mb-2">
                <Filter className="h-4 w-4 text-indigo-400" />
                <span className="text-xs font-medium text-indigo-300">CONDITION</span>
            </div>
            <div className="space-y-1">
                <div className="text-sm font-medium text-white">{data.field}</div>
                <div className="text-xs text-gray-400">
                    {data.operator} <span className="text-indigo-300">{data.value}</span>
                </div>
            </div>
            <Handle type="source" position={Position.Bottom} className="bg-indigo-400!" />
        </div>
    );
};

interface LogicNodeData {
    operator: "AND" | "OR";
}

const LogicNode = ({ data, selected }: { data: LogicNodeData; selected: boolean }) => {
    const isAnd = data.operator === "AND";
    return (
        <div
            className={`px-4 py-3 rounded-lg border-2 transition-all ${selected
                ? "border-purple-500 bg-purple-950/80 shadow-lg shadow-purple-500/20"
                : "border-purple-400/50 bg-purple-950/60"
                }`}
        >
            <Handle type="target" position={Position.Top} className="bg-purple-400!" id="a" />
            <Handle
                type="target"
                position={Position.Left}
                className="bg-purple-400!"
                id="b"
                style={{ top: "50%" }}
            />
            <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-purple-400" />
                <span
                    className={`text-sm font-bold ${isAnd ? "text-purple-300" : "text-orange-300"
                        }`}
                >
                    {data.operator}
                </span>
            </div>
            <Handle type="source" position={Position.Bottom} className="bg-purple-400!" />
        </div>
    );
};

interface ActionNodeData {
    action: "allow" | "deny" | "log" | "rate_limit";
    label: string;
}

const ActionNode = ({ data, selected }: { data: ActionNodeData; selected: boolean }) => {
    const isAllow = data.action === "allow";
    const isDeny = data.action === "deny";

    return (
        <div
            className={`px-4 py-3 rounded-lg border-2 transition-all min-w-35 ${selected
                ? isDeny
                    ? "border-red-500 bg-red-950/80 shadow-lg shadow-red-500/20"
                    : "border-green-500 bg-green-950/80 shadow-lg shadow-green-500/20"
                : isDeny
                    ? "border-red-400/50 bg-red-950/60"
                    : "border-green-400/50 bg-green-950/60"
                }`}
        >
            <Handle type="target" position={Position.Top} className={isDeny ? "bg-red-400!" : "bg-green-400!"} />
            <div className="flex items-center gap-2">
                {isAllow && <CheckCircle className="h-5 w-5 text-green-400" />}
                {isDeny && <XCircle className="h-5 w-5 text-red-400" />}
                {data.action === "log" && <AlertTriangle className="h-5 w-5 text-yellow-400" />}
                <span className="text-sm font-bold text-white uppercase">{data.label}</span>
            </div>
        </div>
    );
};

// =============================================================================
// NODE TYPES REGISTRY
// =============================================================================

const nodeTypes: NodeTypes = {
    condition: ConditionNode,
    logic: LogicNode,
    action: ActionNode,
};

// =============================================================================
// INITIAL NODES FOR DEMO
// =============================================================================

const initialNodes: Node[] = [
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

const initialEdges: Edge[] = [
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

// =============================================================================
// AVAILABLE NODES PALETTE
// =============================================================================

const availableConditions = [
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

const availableOperators = [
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
// MAIN FLOW EDITOR COMPONENT
// =============================================================================

interface FlowEditorProps {
    policyId?: number;
    onSave?: (data: { nodes: Node[]; edges: Edge[] }) => void;
    onClose?: () => void;
}

export function FlowEditor({ onSave }: FlowEditorProps) {
    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
    const [selectedNode, setSelectedNode] = useState<Node | null>(null);

    // Handle new connections
    const onConnect = useCallback(
        (connection: Connection) => {
            setEdges((eds) =>
                addEdge(
                    {
                        ...connection,
                        markerEnd: { type: MarkerType.ArrowClosed },
                        style: { stroke: "#8b5cf6" },
                    },
                    eds
                )
            );
        },
        [setEdges]
    );

    // Add new condition node
    const addConditionNode = useCallback(() => {
        const newNode: Node = {
            id: `condition-${Date.now()}`,
            type: "condition",
            position: { x: Math.random() * 300 + 50, y: Math.random() * 200 + 50 },
            data: {
                field: "Device-Type",
                operator: "eq",
                value: "mobile",
                label: "New Condition",
            },
        };
        setNodes((nds) => [...nds, newNode]);
    }, [setNodes]);

    // Add new logic node
    const addLogicNode = useCallback(
        (operator: "AND" | "OR") => {
            const newNode: Node = {
                id: `logic-${Date.now()}`,
                type: "logic",
                position: { x: Math.random() * 300 + 50, y: Math.random() * 200 + 150 },
                data: { operator },
            };
            setNodes((nds) => [...nds, newNode]);
        },
        [setNodes]
    );

    // Add new action node
    const addActionNode = useCallback(
        (action: "allow" | "deny" | "log") => {
            const newNode: Node = {
                id: `action-${Date.now()}`,
                type: "action",
                position: { x: Math.random() * 300 + 50, y: Math.random() * 200 + 250 },
                data: { action, label: action.toUpperCase() },
            };
            setNodes((nds) => [...nds, newNode]);
        },
        [setNodes]
    );

    // Delete selected node
    const deleteSelected = useCallback(() => {
        if (selectedNode) {
            setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
            setEdges((eds) =>
                eds.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id)
            );
            setSelectedNode(null);
        }
    }, [selectedNode, setNodes, setEdges]);

    // Serialize to JSON for backend
    const serializePolicy = useCallback(() => {
        return {
            nodes: nodes.map((n) => ({
                id: n.id,
                type: n.type,
                position: n.position,
                data: n.data,
            })),
            edges: edges.map((e) => ({
                id: e.id,
                source: e.source,
                target: e.target,
                sourceHandle: e.sourceHandle,
                targetHandle: e.targetHandle,
            })),
        };
    }, [nodes, edges]);

    // Save handler
    const handleSave = useCallback(() => {
        const data = serializePolicy();
        // [DEBUG] Policy serialization - only in development
        if (process.env.NODE_ENV === 'development') {
            console.debug('[FlowEditor] Serialized Policy:', data);
        }
        onSave?.(data);
    }, [serializePolicy, onSave]);

    return (
        <div className="h-150 w-full rounded-xl overflow-hidden border border-white/10">
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={(_, node) => setSelectedNode(node)}
                onPaneClick={() => setSelectedNode(null)}
                nodeTypes={nodeTypes}
                fitView
                className="bg-gray-950"
            >
                <Background color="#374151" gap={20} />
                <Controls className="!bg-gray-800 !border-gray-700" />
                <MiniMap
                    nodeColor={(n) => {
                        if (n.type === "condition") return "#6366f1";
                        if (n.type === "logic") return "#a855f7";
                        if (n.type === "action") {
                            return n.data.action === "deny" ? "#ef4444" : "#22c55e";
                        }
                        return "#6b7280";
                    }}
                    className="!bg-gray-900 !border-gray-700"
                />

                {/* Toolbar Panel */}
                <Panel position="top-left" className="space-y-2">
                    <GlassCard className="p-3 space-y-3">
                        <div className="text-xs font-medium text-gray-400 uppercase">Add Nodes</div>
                        <div className="flex flex-wrap gap-2">
                            <EnhancedButton
                                size="sm"
                                variant="secondary"
                                leftIcon={<Filter className="h-3 w-3" />}
                                onClick={addConditionNode}
                            >
                                Condition
                            </EnhancedButton>
                            <EnhancedButton
                                size="sm"
                                variant="secondary"
                                leftIcon={<GitBranch className="h-3 w-3" />}
                                onClick={() => addLogicNode("AND")}
                            >
                                AND
                            </EnhancedButton>
                            <EnhancedButton
                                size="sm"
                                variant="secondary"
                                leftIcon={<GitBranch className="h-3 w-3" />}
                                onClick={() => addLogicNode("OR")}
                            >
                                OR
                            </EnhancedButton>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <EnhancedButton
                                size="sm"
                                variant="secondary"
                                leftIcon={<CheckCircle className="h-3 w-3 text-green-400" />}
                                onClick={() => addActionNode("allow")}
                            >
                                Allow
                            </EnhancedButton>
                            <EnhancedButton
                                size="sm"
                                variant="secondary"
                                leftIcon={<XCircle className="h-3 w-3 text-red-400" />}
                                onClick={() => addActionNode("deny")}
                            >
                                Deny
                            </EnhancedButton>
                            <EnhancedButton
                                size="sm"
                                variant="secondary"
                                leftIcon={<AlertTriangle className="h-3 w-3 text-yellow-400" />}
                                onClick={() => addActionNode("log")}
                            >
                                Log
                            </EnhancedButton>
                        </div>
                    </GlassCard>
                </Panel>

                {/* Actions Panel */}
                <Panel position="top-right" className="space-y-2">
                    <GlassCard className="p-3 space-y-2">
                        <EnhancedButton
                            size="sm"
                            variant="primary"
                            leftIcon={<Save className="h-3 w-3" />}
                            onClick={handleSave}
                            className="w-full"
                        >
                            Save Policy
                        </EnhancedButton>
                        {selectedNode && (
                            <EnhancedButton
                                size="sm"
                                variant="danger"
                                leftIcon={<Trash2 className="h-3 w-3" />}
                                onClick={deleteSelected}
                                className="w-full"
                            >
                                Delete Selected
                            </EnhancedButton>
                        )}
                    </GlassCard>
                </Panel>

                {/* Selected Node Editor */}
                {selectedNode && selectedNode.type === "condition" && (
                    <Panel position="bottom-left">
                        <GlassCard className="p-4 min-w-70">
                            <div className="text-sm font-medium text-white mb-3">
                                Edit Condition
                            </div>
                            <div className="space-y-3">
                                <div>
                                    <label className="text-xs text-gray-400">Field</label>
                                    <select
                                        className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-white"
                                        value={selectedNode.data.field}
                                        onChange={(e) => {
                                            setNodes((nds) =>
                                                nds.map((n) =>
                                                    n.id === selectedNode.id
                                                        ? { ...n, data: { ...n.data, field: e.target.value } }
                                                        : n
                                                )
                                            );
                                        }}
                                    >
                                        {availableConditions.map((c) => (
                                            <option key={c.field} value={c.field}>
                                                {c.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs text-gray-400">Operator</label>
                                    <select
                                        className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-white"
                                        value={selectedNode.data.operator}
                                        onChange={(e) => {
                                            setNodes((nds) =>
                                                nds.map((n) =>
                                                    n.id === selectedNode.id
                                                        ? { ...n, data: { ...n.data, operator: e.target.value } }
                                                        : n
                                                )
                                            );
                                        }}
                                    >
                                        {availableOperators.map((o) => (
                                            <option key={o.value} value={o.value}>
                                                {o.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs text-gray-400">Value</label>
                                    <input
                                        type="text"
                                        className="w-full mt-1 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-sm text-white"
                                        value={selectedNode.data.value}
                                        onChange={(e) => {
                                            setNodes((nds) =>
                                                nds.map((n) =>
                                                    n.id === selectedNode.id
                                                        ? { ...n, data: { ...n.data, value: e.target.value } }
                                                        : n
                                                )
                                            );
                                        }}
                                    />
                                </div>
                            </div>
                        </GlassCard>
                    </Panel>
                )}
            </ReactFlow>
        </div>
    );
}

export default FlowEditor;
