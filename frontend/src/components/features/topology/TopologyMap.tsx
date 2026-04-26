"use client";

import { useCallback, useEffect } from 'react';
import type {
    Connection,
    Edge,
    Node} from 'reactflow';
import ReactFlow, {
    addEdge,
    Background,
    Controls,
    MiniMap,
    useEdgesState,
    useNodesState,
} from 'reactflow';
// import 'reactflow/dist/base.css';

interface ZabbixHost {
    hostid: string;
    name: string;
    available: string;
}

interface TopologyMapProps {
    hosts?: ZabbixHost[];
}

const initialNodes: Node[] = [
    { id: '1', position: { x: 250, y: 0 }, data: { label: 'Core Router (Mikrotik)' }, className: 'bg-white border-2 border-stone-400 p-2 rounded w-37.5 text-center' },
    { id: '2', position: { x: 100, y: 150 }, data: { label: 'Distribution Switch 1' }, className: 'bg-white border-2 border-stone-400 p-2 rounded w-37.5 text-center' },
    { id: '3', position: { x: 400, y: 150 }, data: { label: 'Distribution Switch 2' }, className: 'bg-white border-2 border-stone-400 p-2 rounded w-37.5 text-center' },
    { id: '4', position: { x: 50, y: 300 }, data: { label: 'AP Lab 1' }, className: 'bg-blue-100 border-2 border-blue-400 p-2 rounded w-37.5 text-center' },
    { id: '5', position: { x: 200, y: 300 }, data: { label: 'AP Lab 2' }, className: 'bg-blue-100 border-2 border-blue-400 p-2 rounded w-37.5 text-center' },
];

const initialEdges: Edge[] = [
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3', animated: true },
    { id: 'e2-4', source: '2', target: '4' },
    { id: 'e2-5', source: '2', target: '5' },
];

/**
 * TopologyMap Component.
 *
 * Visualizes network topology using ReactFlow.
 * Automatically arranges nodes in a grid layout based on Zabbix hosts.
 */
export default function TopologyMap({ hosts = [] }: TopologyMapProps) {
    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

    useEffect(() => {
        if (hosts.length > 0) {
            // Map Zabbix hosts to nodes
            // Simple grid layout
            const newNodes: Node[] = hosts.map((host, index) => {
                const col = index % 5;
                const row = Math.floor(index / 5);
                return {
                    id: host.hostid,
                    position: { x: col * 200 + 50, y: row * 150 + 50 },
                    data: { label: host.name },
                    className: `p-2 rounded w-37.5 text-center border-2 ${host.available === '1'
                        ? 'bg-[rgba(16,185,129,0.2)] border-emerald-500 text-white'
                        : host.available === '2'
                            ? 'bg-red-500/20 border-red-500 text-white'
                            : 'bg-[rgba(107,114,128,0.2)] border-gray-500 text-white'
                        }`,
                };
            });
            setNodes(newNodes);
            // We assume no edges for now as Zabbix API doesn't give topology directly without configuration
            setEdges([]);
        }
    }, [hosts, setNodes, setEdges]);

    const onConnect = useCallback(
        (params: Connection) => setEdges((eds) => addEdge(params, eds)),
        [setEdges]
    );

    return (
        <div style={{ width: '100%', height: '600px' }} className="border rounded-lg shadow-sm bg-slate-900 border-slate-800">
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                fitView
            >
                <Controls className="bg-[rgba(255,255,255,0.1)] border-[rgba(255,255,255,0.1)]" />
                <MiniMap className="bg-slate-900 border-slate-800" nodeColor="#64748b" maskColor="rgba(0,0,0,0.6)" />
                <Background gap={12} size={1} color="#334155" />
            </ReactFlow>
        </div>
    );
}
