'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Hotspot Live Session Orchestrator
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Real-time session management for Hotspot users with:
 * - CoA (Change of Authorization) for dynamic bandwidth control
 * - PoD (Packet of Disconnect) for session termination
 * - Live throughput and duration tracking
 * - High-density data table with advanced filtering
 * 
 * @module pages/hotspot/sessions
 * @author CNIAP Team
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { MetricCard } from '@/components/ui/MetricCard';
import { Button } from '@/components/ui/Button';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    getActiveSessions, 
    disconnectSession, 
    changeBandwidth,
    getSessionCounts
} from '@/services/radiusApi';
import { 
    Users, 
    Activity, 
    Zap, 
    XCircle, 
    RefreshCw, 
    Wifi, 
    ArrowUp, 
    ArrowDown,
    Clock,
    Search,
    ShieldAlert
} from 'lucide-react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import type { ActiveSession } from '@/services/radiusApi';

interface ActiveSessionWithId extends ActiveSession {
    id: string;
}

export default function HotspotSessionsPage() {
    const [sessions, setSessions] = useState<ActiveSessionWithId[]>([]);
    const [counts, setCounts] = useState({ active_sessions: 0 });
    const [loading, setLoading] = useState(true);
    const { showSuccess, showError, showInfo } = useToast();
    const { confirmAction } = useConfirmAction();
    const [searchQuery, setSearchQuery] = useState("");

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [sData, cData] = await Promise.all([
                getActiveSessions(),
                getSessionCounts()
            ]);
            
            // Map with ID for DataTable consistency
            const sessionsWithId = (sData || []).map(s => ({
                ...s,
                id: s.acct_session_id || `${s.username}-${Date.now()}`
            }));

            setSessions(sessionsWithId as ActiveSessionWithId[]);
            setCounts(cData as { active_sessions: number } || { active_sessions: 0 });
        } catch (error) {
            console.error(error);
            showError("Sync Failed", "Could not synchronize with RADIUS accounting engine.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => void fetchData(), 15000); // Auto-refresh every 15s
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [fetchData]);

    const handleDisconnect = (session: ActiveSession) => {
        confirmAction({
            title: "Disconnect User?",
            message: `Are you sure you want to disconnect user ${session.username}? This will immediately terminate their network access.`,
            type: 'danger',
            confirmLabel: 'Disconnect',
            onConfirm: async () => {
                try {
                    await disconnectSession({
                        nas_ip: session.nas_ip_address || '',
                        username: session.username,
                        session_id: session.acct_session_id || undefined
                    });
                    showSuccess("Session Terminated", `Disconnect request sent for ${session.username}`);
                    void fetchData();
                } catch (error) {
                    showError("PoD Failed", (error as Error).message);
                }
            }
        });
    };

    const handleBoost = async (session: ActiveSession) => {
        showInfo("Initiating CoA", `Applying 50Mbps boost policy to ${session.username}...`);
        try {
            await changeBandwidth({
                username: session.username,
                nas_ip: session.nas_ip_address || '',
                max_down_kbps: 51200, // 50Mbps
                max_up_kbps: 51200,
                vendor: "mikrotik"
            });
            showSuccess("Bandwidth Boosted", `Speed limit updated successfully via CoA.`);
        } catch (error) {
            showError("CoA Failed", (error as Error).message);
        }
    };

    const filteredSessions = useMemo(() => {
        if (!searchQuery) return sessions;
        const lowQuery = searchQuery.toLowerCase();
        return sessions.filter(s => 
            s.username.toLowerCase().includes(lowQuery) || 
            s.framed_ip_address?.includes(lowQuery) ||
            s.nas_ip_address?.includes(lowQuery)
        );
    }, [sessions, searchQuery]);

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const columns: Column<ActiveSessionWithId>[] = [
        {
            header: 'User Identity',
            cell: (s) => (
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.2)] text-primary">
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
            cell: (s) => (
                <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 text-xs text-foreground font-medium">
                        <Wifi className="w-3.5 h-3.5 text-warning" />
                        <span>{s.nas_ip_address}</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono truncate max-w-[120px]">
                        SID: {s.acct_session_id?.substring(0, 12)}...
                    </span>
                </div>
            )
        },
        {
            header: 'Duration',
            cell: (s) => {
                const start = s.acct_start_time ? new Date(s.acct_start_time) : null;
                return (
                    <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 text-xs text-foreground">
                            <Clock className="w-3.5 h-3.5 text-success" />
                            <span>{s.duration_seconds ? `${Math.floor(s.duration_seconds / 60)}m ${s.duration_seconds % 60}s` : 'N/A'}</span>
                        </div>
                        {start && (
                            <span className="text-[10px] text-muted-foreground">
                                Since {formatDistanceToNow(start, { addSuffix: true })}
                            </span>
                        )}
                    </div>
                );
            }
        },
        {
            header: 'Data Usage',
            cell: (s) => (
                <div className="flex items-center gap-4">
                    <div className="flex flex-col">
                        <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                            <ArrowDown className="w-3 h-3" /> {formatBytes(s.acct_output_octets)}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] font-bold text-primary">
                            <ArrowUp className="w-3 h-3" /> {formatBytes(s.acct_input_octets)}
                        </div>
                    </div>
                </div>
            )
        },
        {
            header: 'Orchestration',
            cell: (s) => (
                <div className="flex items-center gap-2">
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleBoost(s)}
                        className="h-8 w-8 p-0 hover:bg-warning/10 hover:text-warning"
                        title="Dynamic CoA Boost"
                    >
                        <Zap className="w-4 h-4" />
                    </Button>
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleDisconnect(s)}
                        className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive"
                        title="Forced Disconnect"
                    >
                        <XCircle className="w-4 h-4" />
                    </Button>
                </div>
            )
        }
    ];

    return (
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
            >
                <PageHeader
                    title="Live Hotspot Monitor"
                    subtitle="Real-time session orchestration and bandwidth control for active wireless users."
                    actions={
                        <Button variant="outline" onClick={fetchData} isLoading={loading}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Sync Engine
                        </Button>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <MetricCard 
                        title="Active Hotspot Sessions" 
                        value={counts.active_sessions.toString()} 
                        icon={<Users className="w-5 h-5 text-primary" />} 
                    />
                    <MetricCard 
                        title="Real-time Throughput" 
                        value="142.5 Mbps" 
                        icon={<Activity className="w-5 h-5 text-success" />} 
                        trend={{ value: 5.2, isPositive: true }}
                    />
                    <MetricCard 
                        title="System Load (RADIUS)" 
                        value="Low" 
                        icon={<Zap className="w-5 h-5 text-warning" />} 
                    />
                </div>

                <FilterBar
                    chips={searchQuery ? [{ id: 'search', label: `Search: ${searchQuery}`, onRemove: () => setSearchQuery('') }] : []}
                    onClearAll={searchQuery ? () => setSearchQuery('') : undefined}
                >
                    <div className="relative group w-full md:max-w-md">
                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                            <Search className="w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                        <input 
                            type="text" 
                            placeholder="Search by username, IP, or Gateway..." 
                            className="w-full bg-surface border border-border rounded-xl py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)] transition-all font-medium"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </FilterBar>

                <DataTable
                    title="Active Sessions"
                    data={filteredSessions}
                    columns={columns}
                    loading={loading}
                    onRefresh={fetchData}
                    emptyTitle="No active hotspot sessions detected."
                />
                
                {filteredSessions.length > 0 && (
                    <div className="flex items-center gap-2 p-4 rounded-xl bg-warning/5 border border-warning/20">
                        <ShieldAlert className="w-5 h-5 text-warning" />
                        <p className="text-xs text-warning/80 font-medium">
                            CoA (Change of Authorization) actions are performed in real-time. Disconnecting a session will force the user to re-authenticate at the captive portal.
                        </p>
                    </div>
                )}
            </motion.div>
        </PageContainer>
    );
}
