"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "@/lib/next-compat";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { MetricCard } from "@/components/ui/MetricCard";
import { 
    Activity, 
    Radio, 
    Wifi, 
    RefreshCw, 
    Zap, 
    Network,
    Globe,
    Cpu,
    Database,
    ArrowUpRight,
    ArrowDownRight
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { CollectorStatus, CacheStats, FlowData, TopTalker } from "@/services/traffic-api";
import trafficService from "@/services/traffic-api";
import { useToast } from "@/context/ToastContext";
import { FilterBar } from "@/components/features/monitoring/FilterBar";

export default function TrafficPage() {
    // [2026-05-21] Codex
    // CHANGE  : Preserve NAS drilldown context sent from NAS detail analytics.
    // REASON  : Traffic analytics stays a shared page while operators retain the
    //           selected NAS context without issuing per-row NAS flow queries.
    // IMPACT  : NAS detail -> traffic drilldown path.
    // REF     : NAS-RUST-FLOW-DRILLDOWN
    const searchParams = useSearchParams();
    const { showError } = useToast();
    const [collectorStatus, setCollectorStatus] = useState<CollectorStatus | null>(null);
    const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
    const [flowData, setFlowData] = useState<FlowData | null>(null);
    const [topTalkers, setTopTalkers] = useState<TopTalker[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [period, setPeriod] = useState<'1h' | '6h' | '24h' | '7d'>('24h');
    const nasFilter = searchParams.get("nas");

    // Load data
    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [status, cache, flows, talkers] = await Promise.all([
                trafficService.getCollectorStatus().catch(err => { console.error(err); return null; }),
                trafficService.getCacheStats().catch(err => { console.error(err); return null; }),
                trafficService.getFlows().catch(err => { console.error(err); return null; }),
                trafficService.getTopTalkers({ limit: 10, period }).catch(err => { console.error(err); return []; }),
            ]);
            
            setCollectorStatus(status);
            setCacheStats(cache);
            setFlowData(flows);
            setTopTalkers(talkers || []);
        } catch (err) {
            console.error("Failed to load traffic data:", err);
            showError("Network Error", "Failed to reach the Rust Stream Processor engine.");
        } finally {
            setIsLoading(false);
        }
    }, [period, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadData();
        }, 0);
        const interval = setInterval(() => void loadData(), 30000);
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [loadData]);

    const stats = useMemo(() => {
        const netflow = collectorStatus?.netflow.packets_received || 0;
        const sflow = collectorStatus?.sflow.packets_received || 0;
        const ipfix = collectorStatus?.ipfix.packets_received || 0;
        const total = flowData?.total_flows_ingested || (netflow + sflow + ipfix);
        
        const hitRate = cacheStats 
            ? (cacheStats.mac_cache.hits / (cacheStats.mac_cache.hits + cacheStats.mac_cache.misses || 1)) * 100 
            : 0;

        return { total, hitRate };
    }, [collectorStatus, flowData, cacheStats]);

    return (
        <PageContainer>
            <PageHeader
                title="Traffic Analytics"
                subtitle="High-performance NetFlow, sFlow, and IPFIX stream monitoring powered by Rust engine."
                icon={Network}
                breadcrumbs={[{ label: 'Infrastructure' }, { label: 'Traffic' }]}
                actions={
                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-surface-1 rounded-lg border border-border">
                            <div className={`w-2 h-2 rounded-full ${cacheStats?.collector.running ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                            <span className="text-xs font-bold uppercase tracking-wider text-foreground-muted">
                                Engine: {cacheStats?.collector.running ? 'Active' : 'Offline'}
                            </span>
                        </div>
                        <Button
                            variant="secondary"
                            leftIcon={<RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />}
                            onClick={loadData}
                            isLoading={isLoading}
                        >
                            Sync
                        </Button>
                    </div>
                }
            />

            <FilterBar
                className="mb-6"
                chips={[
                    { id: "period", label: `Window: ${period}`, onRemove: () => setPeriod("24h") },
                    ...(nasFilter ? [{ id: "nas", label: `NAS: ${nasFilter}` }] : []),
                ]}
                onClearAll={() => setPeriod("24h")}
                trailing={
                    <span className="text-xs text-muted-foreground">
                        Top talkers respect the selected window
                    </span>
                }
            >
                <div className="flex flex-wrap gap-2">
                    {(["1h", "6h", "24h", "7d"] as const).map((p) => (
                        <Button
                            key={p}
                            type="button"
                            size="sm"
                            variant={period === p ? "default" : "outline"}
                            onClick={() => setPeriod(p)}
                        >
                            {p}
                        </Button>
                    ))}
                </div>
            </FilterBar>

            {/* Top Metric Grid */}
            <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
                <MetricCard 
                    title="NetFlow v5/v9"
                    value={collectorStatus?.netflow.packets_received.toLocaleString() || "0"}
                    icon={<Radio className="h-5 w-5 text-blue-400" />}
                    loading={isLoading}
                    trend={{ value: 4, isPositive: true }}
                />
                <MetricCard 
                    title="sFlow Ingest"
                    value={collectorStatus?.sflow.packets_received.toLocaleString() || "0"}
                    icon={<Wifi className="h-5 w-5 text-emerald-400" />}
                    loading={isLoading}
                    trend={{ value: 12, isPositive: true }}
                />
                <MetricCard 
                    title="IPFIX Stream"
                    value={collectorStatus?.ipfix.packets_received.toLocaleString() || "0"}
                    icon={<Network className="h-5 w-5 text-purple-400" />}
                    loading={isLoading}
                />
                <MetricCard 
                    title="Total Flow Ingest"
                    value={stats.total.toLocaleString()}
                    icon={<Activity className="h-5 w-5 text-amber-400" />}
                    loading={isLoading}
                    trend={{ value: 8, isPositive: true }}
                />
            </div>

            {/* Middle Section: Performance & Intelligence */}
            <div className="grid gap-6 grid-cols-1 lg:grid-cols-3">
                <Card className="lg:col-span-2 p-6 bg-surface-1/50 border-border/50 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                        <Cpu className="w-32 h-32" />
                    </div>
                    
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="text-lg font-bold text-foreground">Top Talkers</h3>
                            <p className="text-sm text-foreground-muted">High-bandwidth endpoints detected in selected period</p>
                        </div>
                        <div className="flex p-1 bg-[rgba(0,0,0,0.2)] rounded-xl border border-[rgba(255,255,255,0.05)]">
                            {(['1h', '24h', '7d'] as const).map((p) => (
                                <button
                                    key={p}
                                    onClick={() => setPeriod(p)}
                                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${period === p 
                                        ? 'bg-surface-2 text-primary shadow-lg ring-1 ring-[rgba(255,255,255,0.05)]' 
                                        : 'text-foreground-muted hover:text-foreground'}`}
                                >
                                    {p.toUpperCase()}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-border/50">
                                    <th className="px-4 py-3 text-left text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Endpoint</th>
                                    <th className="px-4 py-3 text-right text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Consumption</th>
                                    <th className="px-4 py-3 text-right text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Flows</th>
                                    <th className="px-4 py-3 text-center text-[10px] font-bold text-foreground-muted uppercase tracking-widest">Direction</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/30">
                                <AnimatePresence mode="popLayout">
                                    {topTalkers.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-20 text-center text-foreground-muted italic">
                                                No traffic patterns detected for this window.
                                            </td>
                                        </tr>
                                    ) : topTalkers.map((talker, idx) => (
                                        <motion.tr
                                            key={talker.ip}
                                            initial={{ opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: idx * 0.05 }}
                                            className="group hover:bg-[rgba(255,255,255,0.05)] transition-colors cursor-default"
                                        >
                                            <td className="px-4 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${idx < 3 ? 'bg-[rgba(6,182,212,0.2)] text-primary border border-[rgba(6,182,212,0.3)]' : 'bg-surface-2 text-foreground-muted border border-border'}`}>
                                                        {idx + 1}
                                                    </div>
                                                    <div>
                                                        <p className="font-mono text-sm text-foreground font-bold">{talker.ip}</p>
                                                        <p className="text-[10px] text-foreground-muted truncate max-w-[150px]">{talker.hostname || "Edge Device"}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-4 text-right">
                                                <span className="font-black text-foreground">
                                                    {trafficService.formatBytes(talker.total_bytes)}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-right">
                                                <Badge variant="muted" className="font-mono">{talker.flows.toLocaleString()}</Badge>
                                            </td>
                                            <td className="px-4 py-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    {talker.bytes_out > talker.bytes_in ? (
                                                        <Badge variant="destructive" className="gap-1 px-1.5">
                                                            <ArrowUpRight className="w-3 h-3" /> OUT
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="success" className="gap-1 px-1.5">
                                                            <ArrowDownRight className="w-3 h-3" /> IN
                                                        </Badge>
                                                    )}
                                                </div>
                                            </td>
                                        </motion.tr>
                                    ))}
                                </AnimatePresence>
                            </tbody>
                        </table>
                    </div>
                </Card>

                <div className="space-y-6">
                    {/* Cache Efficiency */}
                    <Card className="p-6 bg-surface-1 border-border relative overflow-hidden">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold flex items-center gap-2">
                                <Zap className="w-4 h-4 text-yellow-400" />
                                Cache Efficiency
                            </h3>
                            <Badge variant={stats.hitRate > 90 ? "success" : "warning"}>
                                {stats.hitRate.toFixed(1)}%
                            </Badge>
                        </div>
                        
                        <div className="space-y-4">
                            <div>
                                <div className="flex justify-between text-xs mb-2">
                                    <span className="text-foreground-muted font-bold">MAC RESOLUTION HITS</span>
                                    <span className="text-foreground font-black">{cacheStats?.mac_cache.hits.toLocaleString() || 0}</span>
                                </div>
                                <div className="h-1.5 bg-[rgba(0,0,0,0.4)] rounded-full overflow-hidden">
                                    <motion.div 
                                        initial={{ width: 0 }}
                                        animate={{ width: `${stats.hitRate}%` }}
                                        className="h-full bg-gradient-to-r from-blue-500 to-primary rounded-full shadow-[0_0_10px_rgba(139,92,246,0.5)]"
                                    />
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4 pt-2">
                                <div className="p-3 rounded-xl bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-tighter mb-1">Misses</p>
                                    <p className="text-lg font-black text-amber-500">{cacheStats?.mac_cache.misses.toLocaleString() || 0}</p>
                                </div>
                                <div className="p-3 rounded-xl bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                                    <p className="text-[10px] font-bold text-foreground-muted uppercase tracking-tighter mb-1">Sessions</p>
                                    <p className="text-lg font-black text-blue-400">{cacheStats?.session_cache.active_sessions.toLocaleString() || 0}</p>
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* Protocol Matrix */}
                    <Card className="p-6 bg-surface-1 border-border">
                        <h3 className="font-bold mb-4 flex items-center gap-2">
                            <Globe className="w-4 h-4 text-primary" />
                            Protocol Matrix
                        </h3>
                        <div className="space-y-4">
                            {[
                                { name: "TCP (HTTPS/Data)", value: 68, color: "bg-blue-500" },
                                { name: "UDP (Voice/Video)", value: 24, color: "bg-emerald-500" },
                                { name: "ICMP (Diagnostics)", value: 5, color: "bg-amber-500" },
                                { name: "Other", value: 3, color: "bg-slate-500" }
                            ].map((proto) => (
                                <div key={proto.name} className="group cursor-default">
                                    <div className="flex justify-between text-[11px] font-bold mb-1.5">
                                        <span className="text-foreground-muted group-hover:text-foreground transition-colors">{proto.name}</span>
                                        <span className="text-foreground">{proto.value}%</span>
                                    </div>
                                    <div className="h-1 bg-[rgba(0,0,0,0.4)] rounded-full overflow-hidden">
                                        <motion.div 
                                            initial={{ width: 0 }}
                                            animate={{ width: `${proto.value}%` }}
                                            className={`h-full ${proto.color} rounded-full opacity-80 group-hover:opacity-100 transition-opacity`}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* System Engine */}
                    <div className="p-4 rounded-2xl bg-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.2)] flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-[rgba(6,182,212,0.2)] flex items-center justify-center text-primary">
                            <Database className="w-5 h-5" />
                        </div>
                        <div>
                            <p className="text-xs font-black text-primary uppercase tracking-widest">TimescaleDB Store</p>
                            <p className="text-[10px] text-foreground-muted">Optimized hyper-table ingestion active</p>
                        </div>
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
