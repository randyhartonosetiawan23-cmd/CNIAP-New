// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make topology graph refreshes single-flight and cancellable on cleanup.
// REASON  : The 30-second graph refresh could overlap a slow request and retain an obsolete API call after route changes.
// IMPACT  : Topology visualization request lifecycle only; graph payload and rendering contracts are unchanged.
// REF     : UI-AUDIT-TOPOLOGY-LIFECYCLE-2026-09-16

import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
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
import { Loader2, RefreshCw, LayoutTemplate } from '@/lib/icons';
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

const getLayoutedElements = (nodes: Node[], edges: Edge[], direction = 'TB') => {
  if (nodes.length === 0) return { nodes: [], edges: [] };

  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  const isHorizontal = direction === 'LR';
  dagreGraph.setGraph({ rankdir: direction, nodesep: 60, ranksep: 80 });

  const nodeIds = new Set(nodes.map(n => n.id));

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: 220, height: 180 });
  });

  // Only add edges where both source and target exist in nodes
  const validEdges = edges.filter(edge => nodeIds.has(edge.source) && nodeIds.has(edge.target));
  validEdges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id) || { x: 110, y: 90 };
    node.targetPosition = isHorizontal ? Position.Left : Position.Top;
    node.sourcePosition = isHorizontal ? Position.Right : Position.Bottom;
    node.position = { 
      x: (nodeWithPosition.x ?? 110) - 110, 
      y: (nodeWithPosition.y ?? 90) - 90 
    };
    return node;
  });

  return { nodes: layoutedNodes, edges: validEdges };
};

export default function TopologyMapV2() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [loading, setLoading] = useState(true);
  const [isDemo, setIsDemo] = useState(false);
  const [layoutDir, setLayoutDir] = useState<'TB' | 'LR'>('TB');
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const refreshControllerRef = useRef<AbortController | null>(null);

  const memoizedNodeTypes = useMemo(() => nodeTypes, []);

  const fetchData = useCallback(() => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const controller = new AbortController();
    refreshControllerRef.current = controller;
    const { signal } = controller;

    const refreshPromise = (async () => {
      setLoading(true);
      try {
        const graph: TopologyGraph = await apiFetch<TopologyGraph>('/topology/visual/enhanced', { signal });

        if (signal.aborted) return;
        setIsDemo(!!graph.meta?.is_demo);

        const rfNodes: Node[] = (graph.nodes || []).map(n => ({
          id: n.id,
          type: n.type === 'device' ? 'device' : 'default',
          position: { x: 0, y: 0 },
          data: { ...n.data, label: n.label },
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

        const rfEdges: Edge[] = (graph.edges || []).map(e => ({
          id: e.id,
          source: e.source,
          target: e.target,
          animated: e.type === 'connected',
          style: { stroke: 'var(--color-border)', strokeWidth: 2 },
        }));

        const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(rfNodes, rfEdges, layoutDir);
        setNodes(layoutedNodes);
        setEdges(layoutedEdges);
      } catch (err) {
        if (!signal.aborted) console.error("Topology Error", err);
      } finally {
        if (refreshControllerRef.current === controller) {
          refreshControllerRef.current = null;
          refreshInFlightRef.current = null;
          setLoading(false);
        }
      }
    })();

    refreshInFlightRef.current = refreshPromise;
    return refreshPromise;
  }, [setNodes, setEdges, layoutDir]);

  const handleAutoLayout = useCallback(() => {
    const nextDir = layoutDir === 'TB' ? 'LR' : 'TB';
    setLayoutDir(nextDir);
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(nodes, edges, nextDir);
    setNodes([...layoutedNodes]);
    setEdges([...layoutedEdges]);
  }, [nodes, edges, layoutDir, setNodes, setEdges]);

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
      refreshControllerRef.current?.abort();
      refreshControllerRef.current = null;
      refreshInFlightRef.current = null;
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
          <Button 
            size="icon" 
            variant="ghost" 
            onClick={handleAutoLayout} 
            title={`Toggle Auto Layout (Current: ${layoutDir === 'TB' ? 'Top-to-Bottom' : 'Left-to-Right'})`}
          >
            <LayoutTemplate className="h-4 w-4" />
          </Button>
        </Panel>

 <Panel position="bottom-center" className="bg-surface/90 backdrop-blur-md text-xs text-foreground-muted px-4 py-2 rounded-full border border-border mb-6 shadow-xl">
 <div className="flex items-center gap-6">
 {/* Demo Mode Indicator */}
 <div className={`flex items-center gap-2 px-2 py-0.5 rounded-full border ${isDemo ? 'bg-amber-500/10 border-amber-500/30 text-amber-500' : 'bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.3)] text-emerald-500'}`}>
 <div className={`w-1.5 h-1.5 rounded-full ${isDemo ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
 <span className="font-bold text-[10px]">{isDemo ? 'Demo Data' : 'Live Data'}</span>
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
