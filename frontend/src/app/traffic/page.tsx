"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Badge } from "@/components/ui/Badge";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import {
    Activity,
    ArrowDownUp,
    Radio,
    Wifi,
    Server,
    AlertTriangle,
    RefreshCw,
    TrendingUp,
    TrendingDown,
    Zap,
    Network,
} from "lucide-react";
import type { CollectorStatus, CacheStats, FlowData, TopTalker } from "@/services/trafficApi";
import trafficService from "@/services/trafficApi";

export default function TrafficPage() {
    const [collectorStatus, setCollectorStatus] = useState<CollectorStatus | null>(null);
    const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
    const [flowData, setFlowData] = useState<FlowData | null>(null);
    const [topTalkers, setTopTalkers] = useState<TopTalker[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
    const [period, setPeriod] = useState<'1h' | '24h' | '7d'>('24h');

    // Load data
    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [status, cache, flows, talkers] = await Promise.all([
                trafficService.getCollectorStatus().catch(() => null),
                trafficService.getCacheStats().catch(() => null),
                trafficService.getFlows().catch(() => null),
                trafficService.getTopTalkers({ limit: 10, period }).catch(() => []),
            ]);
            setCollectorStatus(status);
            setCacheStats(cache);
            setFlowData(flows);
            setTopTalkers(talkers || []);
            setLastRefresh(new Date());
        } catch (err) {
            console.error("Failed to load traffic data:", err);
        } finally {
            setIsLoading(false);
        }
    }, [period]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void loadData();
        }, 0);
        // Auto-refresh every 30 seconds
        const interval = setInterval(() => {
            void loadData();
        }, 30000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [loadData]);

    const totalPackets = collectorStatus
        ? collectorStatus.netflow.packets_received +
        collectorStatus.sflow.packets_received +
        collectorStatus.ipfix.packets_received
        : 0;

    return (
        <PageContainer>
            <PageHeader
                title="Traffic Analytics"
                subtitle="NetFlow, sFlow, and IPFIX traffic monitoring"
                icon={Network}
                breadcrumbs={[{ label: 'Traffic' }]}
                actions={
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-foreground-muted">
                            Last refresh: {lastRefresh.toLocaleTimeString()}
                        </span>
                        <EnhancedButton
                            variant="secondary"
                            leftIcon={<RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />}
                            onClick={loadData}
                            disabled={isLoading}
                        >
                            Refresh
                        </EnhancedButton>
                    </div>
                }
            />

            {/* Collector Status */}
            <div className="grid gap-4 md:grid-cols-4">
                <Card className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">NetFlow v5/v9</span>
                        <Radio className="h-4 w-4 text-blue-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                        {collectorStatus?.netflow.packets_received.toLocaleString() || "—"}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                        <Badge variant={collectorStatus?.netflow.enabled ? "success" : "muted"}>
                            UDP {collectorStatus?.netflow.port || 2055}
                        </Badge>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">sFlow</span>
                        <Wifi className="h-4 w-4 text-green-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                        {collectorStatus?.sflow.packets_received.toLocaleString() || "—"}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                        <Badge variant={collectorStatus?.sflow.enabled ? "success" : "muted"}>
                            UDP {collectorStatus?.sflow.port || 6343}
                        </Badge>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">IPFIX</span>
                        <Network className="h-4 w-4 text-purple-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                        {collectorStatus?.ipfix.packets_received.toLocaleString() || "—"}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                        <Badge variant={collectorStatus?.ipfix.enabled ? "success" : "muted"}>
                            UDP {collectorStatus?.ipfix.port || 4739}
                        </Badge>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Total Flows</span>
                        <Activity className="h-4 w-4 text-yellow-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                        {flowData?.total_flows_ingested.toLocaleString() || totalPackets.toLocaleString()}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                        <Badge variant={cacheStats?.collector.running ? "success" : "destructive"}>
                            {cacheStats?.collector.running ? "Running" : "Stopped"}
                        </Badge>
                    </div>
                </Card>
            </div>

            {/* Cache Stats */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card className="p-4">
                    <div className="flex items-center gap-3 mb-3">
                        <Zap className="h-5 w-5 text-green-400" />
                        <h3 className="font-semibold text-white">Cache Hits</h3>
                    </div>
                    <div className="text-3xl font-bold text-green-400">
                        {cacheStats?.mac_cache.hits.toLocaleString() || 0}
                    </div>
                    <p className="text-sm text-gray-500 mt-1">MAC address lookups</p>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3 mb-3">
                        <AlertTriangle className="h-5 w-5 text-yellow-400" />
                        <h3 className="font-semibold text-white">Cache Misses</h3>
                    </div>
                    <div className="text-3xl font-bold text-yellow-400">
                        {cacheStats?.mac_cache.misses.toLocaleString() || 0}
                    </div>
                    <p className="text-sm text-gray-500 mt-1">Database fallback queries</p>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3 mb-3">
                        <Server className="h-5 w-5 text-blue-400" />
                        <h3 className="font-semibold text-white">Hit Rate</h3>
                    </div>
                    <div className="text-3xl font-bold text-blue-400">
                        {cacheStats
                            ? ((cacheStats.mac_cache.hits / (cacheStats.mac_cache.hits + cacheStats.mac_cache.misses || 1)) * 100).toFixed(1)
                            : "—"}%
                    </div>
                    <p className="text-sm text-gray-500 mt-1">Cache efficiency</p>
                </Card>
            </div>

            {/* Top Talkers */}
            <Card className="overflow-hidden">
                <div className="p-4 border-b border-white/10">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-lg font-semibold text-white">Top Talkers</h3>
                            <p className="text-sm text-gray-400">Highest bandwidth consumers in the last 24 hours</p>
                        </div>
                        <div className="flex gap-2">
                            <EnhancedButton variant={period === '1h' ? "secondary" : "ghost"} size="sm" onClick={() => setPeriod('1h')}>1h</EnhancedButton>
                            <EnhancedButton variant={period === '24h' ? "secondary" : "ghost"} size="sm" onClick={() => setPeriod('24h')}>24h</EnhancedButton>
                            <EnhancedButton variant={period === '7d' ? "secondary" : "ghost"} size="sm" onClick={() => setPeriod('7d')}>7d</EnhancedButton>
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-white/10 bg-white/5">
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Rank</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">IP / Hostname</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Bandwidth</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-400 uppercase">Flows</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Direction</th>
                            </tr>
                        </thead>
                        <tbody>
                            {topTalkers.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                                        No traffic data available
                                    </td>
                                </tr>
                            ) : topTalkers.map((talker, idx) => {
                                const direction = talker.bytes_out > talker.bytes_in ? "out" : talker.bytes_in > talker.bytes_out ? "in" : "both";
                                return (
                                    <tr
                                        key={talker.ip}
                                        className="border-b border-white/5 hover:bg-white/5 transition-colors"
                                    >
                                        <td className="px-4 py-3">
                                            <Badge variant={idx < 3 ? "warning" : "muted"}>#{idx + 1}</Badge>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div>
                                                <span className="font-mono text-white">{talker.ip}</span>
                                                <p className="text-xs text-gray-500">{talker.hostname || "—"}</p>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <span className="font-mono text-white">
                                                {trafficService.formatBytes(talker.total_bytes)}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono text-gray-400">
                                            {talker.flows.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-1">
                                                {direction === "in" && (
                                                    <TrendingDown className="h-4 w-4 text-green-400" />
                                                )}
                                                {direction === "out" && (
                                                    <TrendingUp className="h-4 w-4 text-red-400" />
                                                )}
                                                {direction === "both" && (
                                                    <ArrowDownUp className="h-4 w-4 text-blue-400" />
                                                )}
                                                <span className="text-gray-400 text-sm capitalize">{direction}</span>
                                            </div>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Protocol Distribution */}
            <div className="grid gap-4 md:grid-cols-2">
                <Card className="p-4">
                    <h3 className="text-lg font-semibold text-white mb-4">Protocol Distribution</h3>
                    <div className="space-y-3">
                        {[
                            { name: "TCP", percent: 65, color: "bg-blue-500" },
                            { name: "UDP", percent: 28, color: "bg-green-500" },
                            { name: "ICMP", percent: 5, color: "bg-yellow-500" },
                            { name: "Other", percent: 2, color: "bg-gray-500" },
                        ].map((proto) => (
                            <div key={proto.name}>
                                <div className="flex justify-between text-sm mb-1">
                                    <span className="text-gray-400">{proto.name}</span>
                                    <span className="text-white">{proto.percent}%</span>
                                </div>
                                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full ${proto.color} rounded-full transition-all duration-500`}
                                        style={{ width: `${proto.percent}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card className="p-4">
                    <h3 className="text-lg font-semibold text-white mb-4">Rust Engine Status</h3>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-3 rounded-lg bg-white/5">
                            <span className="text-gray-400">Version</span>
                            <Badge variant="info">v0.2.0</Badge>
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-white/5">
                            <span className="text-gray-400">Role</span>
                            <span className="text-white text-sm">Data Plane Stream Processor</span>
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-white/5">
                            <span className="text-gray-400">Collectors</span>
                            <span className="text-white text-sm">NetFlow, sFlow, IPFIX</span>
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-white/5">
                            <span className="text-gray-400">Storage</span>
                            <span className="text-white text-sm">TimescaleDB + Redis</span>
                        </div>
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
