'use client';

import React, { useCallback, useEffect, useState, useMemo } from 'react';
import type {
    Connection,
    Edge,
    Node
} from 'reactflow';
import ReactFlow, {
    Background,
    Controls,
    Position,
    addEdge,
    useNodesState,
    useEdgesState,
    Panel,
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from 'dagre';
import { Loader2, RefreshCw, LayoutTemplate } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
// import { topologyApi, TopologyGraph } from '@/services/topology-api'; // Deprecated
import DeviceNode from './DeviceNode';
import { Button } from '@/components/ui/Button';

// Define types locally if not yet in a shared schema file
interface TopologyNode {
    id: string;
    type: string;
    label: string;
    data: Record<string, unknown>;
}

interface TopologyEdge {
    id: string;
    source: string;
    target: string;
    type: string;
}

interface TopologyGraph {
    nodes: TopologyNode[];
    edges: TopologyEdge[];
    meta?: Record<string, unknown>;
}

const nodeTypes = {
    device: DeviceNode, // Use our custom component for devices.
};

const dagreGraph = new dagre.graphlib.Graph();
dagreGraph.setDefaultEdgeLabel(() => ({}));

const getLayoutedElements = (nodes: Node[], edges: Edge[], direction = 'TB') => {
    const isHorizontal = direction === 'LR';
    dagreGraph.setGraph({ rankdir: direction });

    nodes.forEach((node) => {
        dagreGraph.setNode(node.id, { width: 220, height: 180 });
    });

    edges.forEach((edge) => {
        dagreGraph.setEdge(edge.source, edge.target);
    });

    dagre.layout(dagreGraph);

    const layoutedNodes = nodes.map((node) => {
        const nodeWithPosition = dagreGraph.node(node.id);
        node.targetPosition = isHorizontal ? Position.Left : Position.Top;
        node.sourcePosition = isHorizontal ? Position.Right : Position.Bottom;
        node.position = { x: nodeWithPosition.x - 110, y: nodeWithPosition.y - 90 };
        return node;
    });

    return { nodes: layoutedNodes, edges };
};

export default function TopologyMapV2() {
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);
    const [loading, setLoading] = useState(true);
    const [isDemo, setIsDemo] = useState(false);

    const memoizedNodeTypes = useMemo(() => nodeTypes, []);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            // Updated to use the correct backend endpoint
            const graph: TopologyGraph = await apiFetch<TopologyGraph>('/topology/visual/enhanced');

            // Check metadata for demo mode
            setIsDemo(!!graph.meta?.is_demo);

            const rfNodes: Node[] = graph.nodes.map(n => ({
                id: n.id,
                type: n.type === 'device' ? 'device' : 'default',
                position: { x: 0, y: 0 },
                data: { ...n.data, label: n.label },
                // Generic nodes style (Site/Room) - using inline styles as ReactFlow default nodes require it or class logic
                style: n.type !== 'device' ? {
                    background: 'var(--color-surface)',
                    color: 'var(--color-foreground)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius)',
                    padding: '10px',
                    minWidth: '150px',
                    textAlign: 'center',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                } : undefined
            }));

            const rfEdges: Edge[] = graph.edges.map(e => ({
                id: e.id,
                source: e.source,
                target: e.target,
                animated: e.type === 'connected',
                style: { stroke: 'var(--color-border)', strokeWidth: 2 },
            }));

            const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(rfNodes, rfEdges, 'TB');
            setNodes(layoutedNodes);
            setEdges(layoutedEdges);
        } catch (err) {
            console.error("Topology Error", err);
        } finally {
            setLoading(false);
        }
    }, [setNodes, setEdges]);
    // [TRUNCATED]


    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => {
            void fetchData();
        }, 30000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchData]);

    const onConnect = useCallback((params: Connection) => setEdges((eds) => addEdge(params, eds)), [setEdges]);

    return (
        <div className="h-full w-full min-h-150 bg-background-secondary/50 rounded-xl border border-[rgba(255,255,255,0.05)] relative overflow-hidden">
            {loading && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                    <div className="flex flex-col items-center gap-2">
                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                        <span className="text-sm text-foreground-muted">Analyzing Network Graph...</span>
                    </div>
                </div>
            )}

            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                nodeTypes={memoizedNodeTypes}
                fitView
                className="bg-[url('https://grainy-gradients.vercel.app/noise.svg')] bg-opacity-5"
            >
                <Background gap={20} size={1} color="var(--color-border)" className="opacity-20" />
                <Controls className="bg-surface border-border fill-foreground" />

                <Panel position="top-right" className="bg-surface/80 p-2 rounded-lg border border-border flex gap-2 backdrop-blur-md">
                    <Button size="icon" variant="ghost" onClick={fetchData} title="Refresh Data">
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" title="Auto Layout">
                        <LayoutTemplate className="h-4 w-4" />
                    </Button>
                </Panel>

                <Panel position="bottom-center" className="bg-surface/90 backdrop-blur-md text-xs text-foreground-muted px-4 py-2 rounded-full border border-border mb-6 shadow-xl">
                    <div className="flex items-center gap-6">
                        {/* Demo Mode Indicator */}
                        <div className={`flex items-center gap-2 px-2 py-0.5 rounded-full border ${isDemo ? 'bg-amber-500/10 border-amber-500/30 text-amber-500' : 'bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.3)] text-emerald-500'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${isDemo ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
                            <span className="uppercase font-bold text-[10px]">{isDemo ? 'Demo Data' : 'Live Data'}</span>
                        </div>
                        <div className="w-px h-3 bg-[rgba(255,255,255,0.1)]" />

                        <div className="flex items-center gap-2">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
                            </span>
                            <span>Online</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-warning animate-pulse" />
                            <span>Risk Warning</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-danger" />
                            <span>Offline</span>
                        </div>
                    </div>
                </Panel>
            </ReactFlow>
        </div>
    );
}
