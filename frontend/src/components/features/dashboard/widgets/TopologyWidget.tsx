"use client";

import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";
import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useState } from "react";
import type {
    NodeMouseHandler
} from "reactflow";
import ReactFlow, {
    Background,
    Controls,
    useEdgesState,
    useNodesState
} from "reactflow";
import "reactflow/dist/style.css";

// Graph generation moved to backend API

import dagre from 'dagre';
import type { Edge, Node } from 'reactflow';

// Type for nodes before position assignment
type NodeWithoutPosition = Omit<Node, 'position'> & { position?: Node['position'] };

const dagreGraph = new dagre.graphlib.Graph();
dagreGraph.setDefaultEdgeLabel(() => ({}));

const getLayoutedElements = (nodes: NodeWithoutPosition[], edges: Edge[], direction = 'TB') => {
    dagreGraph.setGraph({ rankdir: direction });

    nodes.forEach((node) => {
        dagreGraph.setNode(node.id, { width: 150, height: 50 });
    });

    edges.forEach((edge) => {
        dagreGraph.setEdge(edge.source, edge.target);
    });

    dagre.layout(dagreGraph);

    const layoutedNodes: Node[] = nodes.map((node) => {
        const nodeWithPosition = dagreGraph.node(node.id);

        // Offset to center
        return {
            ...node,
            position: {
                x: nodeWithPosition.x - 75,
                y: nodeWithPosition.y - 25,
            },
        };
    });

    return { nodes: layoutedNodes, edges };
};

export default function TopologyWidget({ definition, context, onInteraction }: EnterpriseWidgetProps) {
    const { theme } = useTheme();
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const [prevScope, setPrevScope] = useState(context.scope.type);
    const [state, setState] = useState<'IDLE' | 'LOADING' | 'EMPTY'>('LOADING');

    if (prevScope !== context.scope.type) {
        setPrevScope(context.scope.type);
        setState('LOADING');
    }

    // Real Data Fetching
    useEffect(() => {
        let mounted = true;

        async function fetchTopology() {
            try {
                // Determine which API call to make based on scope or just fetch global graph
                // The backend /visual endpoint provides the full graph, filtering should happen there or client side.
                // For now, we fetch the enhanced graph to get status.
                const topologyService = (await import("@/services/topologyApi")).default;
                const graph = await topologyService.getEnhancedGraph();

                if (!mounted) return;

                // Transform API nodes to ReactFlow format
                const reactFlowNodes: NodeWithoutPosition[] = graph.nodes.map(node => ({
                    id: node.id,
                    data: { label: node.label, status: node.status, type: node.type },
                    type: 'default',
                }));

                // Transform API links to ReactFlow edges
                const reactFlowEdges: Edge[] = graph.links.map((link, idx) => ({
                    id: `e-${idx}`,
                    source: link.source,
                    target: link.target,
                    animated: link.status === 'active',
                }));

                // Auto-Layout Logic
                const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
                    reactFlowNodes,
                    reactFlowEdges
                );

                setNodes(layoutedNodes);
                setEdges(layoutedEdges);
                setState('IDLE');
            } catch (error) {
                console.error("Failed to fetch topology:", error);
                setState('EMPTY'); // Or error state
            }
        }

        fetchTopology();

        // Auto-refresh every 60s
        const interval = setInterval(fetchTopology, 60000);

        return () => {
            mounted = false;
            clearInterval(interval);
        };
    }, [context.scope.type, context.scope.id, setNodes, setEdges]);

    const handleNodeClick: NodeMouseHandler = useCallback((event, node) => {
        if (onInteraction) {
            // Determine drill down target based on current scope
            let nextType = 'site';
            if (context.scope.type === 'global') nextType = 'site';
            else if (context.scope.type === 'site') nextType = 'device';
            else if (context.scope.type === 'device') nextType = 'user';

            // Don't drill down further if at leaf
            if (context.scope.type === 'user') return;

            onInteraction({
                type: 'DRILL_DOWN',
                payload: { targetId: node.id, targetType: nextType },
                label: `Focus on ${node.data.label}`
            });
        }
    }, [onInteraction, context.scope.type]);

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={definition.title}
            lastUpdated={new Date()}
            className="h-full w-full"
        >
            <div className="h-full w-full min-h-75 bg-slate-50/50 dark:bg-slate-900/50 rounded-lg">
                <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    onNodesChange={onNodesChange}
                    onEdgesChange={onEdgesChange}
                    onNodeClick={handleNodeClick}
                    fitView
                    attributionPosition="bottom-right"
                    proOptions={{ hideAttribution: true }} // Valid for pro, checking if accepted in free
                >
                    <Controls />
                    <Background color={theme === 'dark' ? '#aaa' : '#555'} gap={16} />
                </ReactFlow>
            </div>
        </EnterpriseWidgetWrapper>
    );
}
