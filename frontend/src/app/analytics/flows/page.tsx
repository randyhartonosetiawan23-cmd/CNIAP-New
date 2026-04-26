"use client";

import { useEffect, useState, useCallback } from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Progress } from "@/components/ui/Progress";
import { apiFetch, apiPost } from "@/lib/api-client";
import { useToast } from "@/context/ToastContext";
import {
    Activity, RefreshCw, Play, Square, Zap, Server,
    ArrowUpRight, ArrowDownRight, Globe, Clock
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface FlowStats {
    status: string;
    flows_per_second: number;
    bytes_per_second: number;
    active_exporters: number;
    dropped_packets?: number;
    last_updated: string | null;
}

interface TopTalker {
    ip: string;
    hostname?: string | null;
    bytes_in: number;
    bytes_out: number;
    flows: number;
}

interface TopTalkersResponse {
    timestamp: string | null;
    window_seconds: number;
    talkers: TopTalker[];
    last_updated: string | null;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export default function NetFlowBrowserPage() {
    const { showSuccess, showError } = useToast();
    const [stats, setStats] = useState<FlowStats | null>(null);
    const [topTalkers, setTopTalkers] = useState<TopTalkersResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isControlling, setIsControlling] = useState(false);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [statsRes, talkersRes] = await Promise.all([
                apiFetch<FlowStats>('/flow/stats'),
                apiFetch<TopTalkersResponse>('/flow/toptalkers')
            ]);
            setStats(statsRes);
            setTopTalkers(talkersRes);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => {
            void fetchData();
        }, 10000); // Refresh every 10s
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchData]);

    const handleControl = async (action: 'start' | 'stop') => {
        setIsControlling(true);
        try {
            await apiPost(`/flow/control/${action}`, { collector: 'all' });
            showSuccess("Command Sent", `Collector ${action} command sent.`);
            setTimeout(fetchData, 2000); // Refresh after delay
        } catch {
            showError("Failed", `Could not ${action} collectors.`);
        } finally {
            setIsControlling(false);
        }
    };

    const maxBytes = topTalkers?.talkers?.length
        ? Math.max(...topTalkers.talkers.map(t => t.bytes_in + t.bytes_out))
        : 1;

    return (
        <PageContainer>
            <PageHeader
                title="NetFlow Browser"
                subtitle="Real-time traffic analysis and flow forensics."
                actions={
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={fetchData} disabled={isLoading}>
                            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
                        </Button>
                        <Button
                            variant="default"
                            onClick={() => handleControl('start')}
                            disabled={isControlling || stats?.status === 'active'}
                        >
                            <Play className="h-4 w-4 mr-2" /> Start
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => handleControl('stop')}
                            disabled={isControlling || stats?.status !== 'active'}
                        >
                            <Square className="h-4 w-4 mr-2" /> Stop
                        </Button>
                    </div>
                }
            />

            {/* Collector Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${stats?.status === 'active' ? 'bg-green-500/20' : 'bg-[rgba(107,114,128,0.2)]'}`}>
                            <Zap className={`h-5 w-5 ${stats?.status === 'active' ? 'text-green-400' : 'text-gray-400'}`} />
                        </div>
                        <div>
                            <div className="text-2xl font-bold">{stats?.flows_per_second?.toLocaleString() || 0}</div>
                            <div className="text-xs text-muted-foreground">Flows/sec</div>
                        </div>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-[rgba(6,182,212,0.2)]">
                            <Activity className="h-5 w-5 text-cyan-400" />
                        </div>
                        <div>
                            <div className="text-2xl font-bold">{formatBytes(stats?.bytes_per_second || 0)}/s</div>
                            <div className="text-xs text-muted-foreground">Throughput</div>
                        </div>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-purple-500/20">
                            <Server className="h-5 w-5 text-purple-400" />
                        </div>
                        <div>
                            <div className="text-2xl font-bold">{stats?.active_exporters || 0}</div>
                            <div className="text-xs text-muted-foreground">Active Exporters</div>
                        </div>
                    </div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-orange-500/20">
                            <Clock className="h-5 w-5 text-orange-400" />
                        </div>
                        <div>
                            <div className="text-sm font-mono">
                                {stats?.last_updated
                                    ? formatDistanceToNow(new Date(stats.last_updated), { addSuffix: true })
                                    : 'Never'}
                            </div>
                            <div className="text-xs text-muted-foreground">Last Update</div>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Top Talkers */}
            <Card>
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold flex items-center gap-2">
                        <Globe className="w-5 h-5 text-primary" /> Top Talkers
                    </h3>
                    {topTalkers?.window_seconds && (
                        <Badge variant="secondary">Last {topTalkers.window_seconds}s</Badge>
                    )}
                </div>

                {topTalkers?.talkers && topTalkers.talkers.length > 0 ? (
                    <div className="space-y-3">
                        {topTalkers.talkers.slice(0, 10).map((talker, idx) => (
                            <div key={talker.ip} className="flex items-center gap-4 p-3 bg-[rgba(0,0,0,0.2)] rounded-lg">
                                <div className="w-8 h-8 rounded-full bg-[rgba(6,182,212,0.2)] flex items-center justify-center text-sm font-bold">
                                    {idx + 1}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-sm">{talker.ip}</span>
                                        {talker.hostname && (
                                            <span className="text-xs text-muted-foreground truncate">({talker.hostname})</span>
                                        )}
                                    </div>
                                    <div className="mt-1">
                                        <Progress
                                            value={(talker.bytes_in + talker.bytes_out) / maxBytes * 100}
                                            className="h-1.5"
                                        />
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="flex items-center gap-1 text-sm text-green-400">
                                        <ArrowDownRight className="w-3 h-3" />
                                        {formatBytes(talker.bytes_in)}
                                    </div>
                                    <div className="flex items-center gap-1 text-sm text-red-400">
                                        <ArrowUpRight className="w-3 h-3" />
                                        {formatBytes(talker.bytes_out)}
                                    </div>
                                </div>
                                <div className="text-right text-xs text-muted-foreground">
                                    {talker.flows.toLocaleString()} flows
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="py-12 text-center text-muted-foreground">
                        <Activity className="w-12 h-12 mx-auto mb-3 opacity-[0.3]" />
                        <p>No flow data available.</p>
                        <p className="text-xs mt-1">Start the collector to begin capturing traffic.</p>
                    </div>
                )}
            </Card>
        </PageContainer>
    );
}
