'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Unified Session Monitor
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * High-performance, standardized session monitoring component used across 
 * RADIUS and Hotspot modules.
 */

import React from 'react';
import { Card } from '@/components/ui/Card';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { formatBytes, formatDuration } from '@/lib/formatters';
import { Power, Gauge, Wifi, Users, Activity, Clock } from 'lucide-react';
import { MetricCard } from '@/components/ui/MetricCard';
import type { ActiveSession } from '@/services/radiusApi';

interface SessionMonitorProps {
    title?: string;
    username?: string;
    nas_ip?: string;
    showMetrics?: boolean;
    compact?: boolean;
}

export function SessionMonitor({
    title = "Active Sessions",
    username,
    nas_ip,
    showMetrics = true,
    compact = false
}: SessionMonitorProps) {
    const { 
        sessions, 
        counts, 
        loading, 
        refresh, 
        handleDisconnect, 
        handleBoost 
    } = useActiveSessions({ username, nas_ip });

    const columns: Column<ActiveSession & { id: string }>[] = [
        {
            header: 'User Identity',
            cell: (s: ActiveSession & { id: string }) => (
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                        <Users className="w-4 h-4" />
                    </div>
                    <div>
                        <div className="font-bold text-foreground">{s.username}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">{s.framed_ip_address || 'No IP'}</div>
                    </div>
                </div>
            )
        },
        {
            header: 'Network Source',
            cell: (s: ActiveSession & { id: string }) => (
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 text-xs text-foreground font-medium">
                        <Wifi className="w-3.5 h-3.5 text-warning" />
                        <span>{s.nas_ip_address}</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono truncate max-w-[120px]">
                        SID: {s.acct_session_id?.substring(0, 8)}...
                    </span>
                </div>
            )
        },
        (!compact ? {
            header: 'Duration',
            cell: (s: ActiveSession & { id: string }) => (
                <div className="flex items-center gap-1.5 text-xs text-foreground">
                    <Clock className="w-3.5 h-3.5 text-success" />
                    <span>{formatDuration(s.duration_seconds)}</span>
                </div>
            )
        } : null),
        {
            header: 'Data Usage',
            cell: (s: ActiveSession & { id: string }) => (
                <div className="flex flex-col text-[10px] font-bold">
                    <span className="text-emerald-400">↓ {formatBytes(s.acct_output_octets)}</span>
                    <span className="text-primary">↑ {formatBytes(s.acct_input_octets)}</span>
                </div>
            )
        },
        {
            header: 'Orchestration',
            cell: (s: ActiveSession & { id: string }) => (
                <div className="flex items-center gap-2">
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleBoost(s)}
                        className="h-8 w-8 p-0 hover:bg-warning/10 hover:text-warning"
                        title="CoA Boost"
                    >
                        <Gauge className="w-4 h-4" />
                    </Button>
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleDisconnect(s)}
                        className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive"
                        title="Terminate"
                    >
                        <Power className="w-4 h-4" />
                    </Button>
                </div>
            )
        }
    ].filter(Boolean) as Column<ActiveSession & { id: string }>[];

    const mappedSessions = sessions.map((s, i) => ({
        ...s,
        id: s.acct_session_id || `sess-${i}`
    }));

    return (
        <div className="space-y-6">
            {showMetrics && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <MetricCard 
                        title="Active Sessions" 
                        value={counts.active_sessions.toString()} 
                        icon={<Users className="w-5 h-5 text-primary" />} 
                    />
                    <MetricCard 
                        title="Live Traffic" 
                        value={formatBytes(sessions.reduce((a, b) => a + b.acct_input_octets + b.acct_output_octets, 0))} 
                        icon={<Activity className="w-5 h-5 text-success" />} 
                    />
                    <MetricCard 
                        title="Avg Duration" 
                        value={formatDuration(sessions.length > 0 ? sessions.reduce((a, b) => a + (b.duration_seconds || 0), 0) / sessions.length : 0)} 
                        icon={<Clock className="w-5 h-5 text-warning" />} 
                    />
                </div>
            )}

            <Card className="p-0 overflow-hidden border border-white/5 bg-surface-subtle/20">
                <DataTable
                    title={title}
                    data={mappedSessions}
                    columns={columns}
                    loading={loading}
                    onRefresh={refresh}
                    enableSearch
                    searchPlaceholder="Search identities or IPs..."
                />
            </Card>
        </div>
    );
}
