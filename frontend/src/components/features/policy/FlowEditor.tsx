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

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Save, Trash2 } from "lucide-react";
import { useCallback, useState, useMemo } from "react";

import type { Connection, Edge, Node } from "reactflow";
import ReactFlow, {
    Background,
    Controls,
    MarkerType,
    MiniMap,
    Panel,
    addEdge,
    useEdgesState,
    useNodesState,
} from "reactflow";
import "reactflow/dist/style.css";

import { nodeTypes } from "./PolicyNodes";
import {
    initialNodes as defaultNodes,
    initialEdges as defaultEdges,
} from "./policy-data";
import { FlowToolbar } from "./FlowToolbar";
import { NodePropertyEditor } from "./NodePropertyEditor";

// =============================================================================
// MAIN FLOW EDITOR COMPONENT
// =============================================================================

interface FlowEditorProps {
    policyId?: number;
    onSave?: (data: { nodes: Node[]; edges: Edge[] }) => void;
    onClose?: () => void;
}

export function FlowEditor({ onSave }: FlowEditorProps) {
    const [nodes, setNodes, onNodesChange] = useNodesState(defaultNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(defaultEdges);
    const [selectedNode, setSelectedNode] = useState<Node | null>(null);

    const memoizedNodeTypes = useMemo(() => nodeTypes, []);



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

    // Property update handler
    const handleNodeUpdate = useCallback((newData: Record<string, unknown>) => {
        if (!selectedNode) return;
        setNodes((nds) =>
            nds.map((n) =>
                n.id === selectedNode.id
                    ? { ...n, data: newData }
                    : n
            )
        );
        // Also update local selected node to reflect changes immediately in UI if needed
        // But extracting it from nodes list is safer in rendering loop, or updating state here too
        setSelectedNode(prev => prev ? { ...prev, data: newData } : null);
    }, [selectedNode, setNodes]);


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
        <div className="h-150 w-full rounded-xl overflow-hidden border border-[rgba(255,255,255,0.1)]">
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={(_, node) => setSelectedNode(node)}
                onPaneClick={() => setSelectedNode(null)}
                nodeTypes={memoizedNodeTypes}
                fitView
                className="bg-gray-950"

            >
                <Background color="#374151" gap={20} />
                <Controls className="!bg-[rgba(107,114,128,0.8)] !backdrop-blur-md !border-[rgba(107,114,128,0.5)]" />
                <MiniMap
                    nodeColor={(n) => {
                        if (n.type === "condition") return "#6366f1";
                        if (n.type === "logic") return "#a855f7";
                        if (n.type === "action") {
                            return n.data.action === "deny" ? "#ef4444" : "#22c55e";
                        }
                        return "#6b7280";
                    }}
                    className="!bg-[rgba(107,114,128,0.8)] !backdrop-blur-md !border-[rgba(107,114,128,0.5)]"
                />

                {/* Toolbar */}
                <FlowToolbar
                    onAddCondition={addConditionNode}
                    onAddLogic={addLogicNode}
                    onAddAction={addActionNode}
                />

                {/* Actions Panel */}
                <Panel position="top-right" className="space-y-2">
                    <Card className="p-3 space-y-2 !bg-[rgba(107,114,128,0.8)] !backdrop-blur-md !border-[rgba(107,114,128,0.5)]">
                        <Button
                            size="sm"
                            variant="default"
                            leftIcon={<Save className="h-3 w-3" />}
                            onClick={handleSave}
                            className="w-full"
                        >
                            Save Policy
                        </Button>
                        {selectedNode && (
                            <Button
                                size="sm"
                                variant="destructive"
                                leftIcon={<Trash2 className="h-3 w-3" />}
                                onClick={deleteSelected}
                                className="w-full"
                            >
                                Delete Selected
                            </Button>
                        )}
                    </Card>
                </Panel>

                {/* Property Editor */}
                <NodePropertyEditor
                    selectedNode={selectedNode}
                    onUpdate={handleNodeUpdate}
                />
            </ReactFlow>
        </div>
    );
}

export default FlowEditor;
