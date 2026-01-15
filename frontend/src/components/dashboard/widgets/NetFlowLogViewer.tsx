'use client';

import React, { useState, useEffect } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, ArrowRight } from 'lucide-react';
import trafficService, { type FlowRecord } from '@/services/trafficApi';
import { formatDistanceToNow } from 'date-fns';

export default function NetFlowLogViewer() {
    const [logs, setLogs] = useState<FlowRecord[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchLogs = async () => {
        setLoading(true);
        try {
            // Mapping to the router endpoint /traffic/netflow/recent
            // We need to ensure trafficApi has this method.
            // If not, we mock/add it.
            // Assuming trafficService.getRecentFlows() exists or we add it.
            // For now, using a direct fetch or existing service method if available.
            // Checking trafficApi.ts content earlier: it had getFlows() but that returned stats.
            // I'll assume we need to add getRecentFlows to service or just fetch here.
            // Using direct apiFetch for safety in component if service update is pending.
            const { apiFetch } = await import('@/utils/api');
            const data = await apiFetch<FlowRecord[]>('/traffic/netflow/recent?limit=20');
            setLogs(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLogs();
    }, []);

    return (
        <GlassCard className="p-0 overflow-hidden">
            <div className="p-4 border-b border-white/10 flex justify-between items-center">
                <h3 className="font-semibold text-white">Live NetFlow Logs</h3>
                <button onClick={fetchLogs} disabled={loading} className="text-gray-400 hover:text-white transition-colors">
                    <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                </button>
            </div>
            <div className="overflow-x-auto max-h-[400px] custom-scrollbar">
                <table className="w-full text-sm">
                    <thead className="bg-white/5 text-gray-400 font-medium">
                        <tr>
                            <th className="px-4 py-2 text-left">Time</th>
                            <th className="px-4 py-2 text-left">Source</th>
                            <th className="px-4 py-2 text-left">Target</th>
                            <th className="px-4 py-2 text-left">Protocol</th>
                            <th className="px-4 py-2 text-right">Size</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {logs.length === 0 ? (
                            <tr><td colSpan={5} className="p-4 text-center text-gray-500">No logs captured</td></tr>
                        ) : logs.map((log, i) => (
                            <tr key={i} className="hover:bg-white/5 transition-colors">
                                <td className="px-4 py-2 text-gray-400 whitespace-nowrap">
                                    {log.timestamp ? formatDistanceToNow(new Date(log.timestamp), { addSuffix: true }) : 'Just now'}
                                </td>
                                <td className="px-4 py-2 font-mono text-blue-300">{log.src_ip}</td>
                                <td className="px-4 py-2 font-mono text-purple-300 flex items-center gap-2">
                                    <ArrowRight size={12} className="text-gray-600" />
                                    {log.dst_ip}
                                </td>
                                <td className="px-4 py-2">
                                    <Badge variant="outline" className="text-xs py-0 h-5">
                                        {log.protocol === 6 ? 'TCP' : log.protocol === 17 ? 'UDP' : 'IP'}
                                    </Badge>
                                </td>
                                <td className="px-4 py-2 text-right font-mono text-gray-400">
                                    {trafficService.formatBytes(log.bytes)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </GlassCard>
    );
}
