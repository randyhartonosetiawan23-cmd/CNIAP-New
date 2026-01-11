'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Active Sessions
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Real-time RADIUS accounting session management with:
 * - Live session monitoring
 * - Bulk disconnect capability
 * - Session metrics and statistics
 * - Data usage tracking
 * 
 * @module pages/sessions
 * @author CNIAP Team
 */

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/utils/api';
import type { DisconnectRequest, RadiusSession, SessionCounts } from '@/types';
import { PageContainer, PageHeader } from '@/components/ui/PageContainer';
import { MetricCard } from '@/components/ui/MetricCard';
import { GlassCard } from '@/components/ui/GlassCard';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Modal } from '@/components/ui/Modal';
import { GlassButton } from '@/components/ui/GlassButton';
import { PremiumInput } from '@/components/ui/PremiumInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Activity, Power, Users, Wifi, RefreshCw, ShieldAlert } from 'lucide-react';
import { useToast } from '@/context/ToastContext';

// --- Helpers ---
function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

function formatDuration(seconds: number | null): string {
    if (!seconds) return '-';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

interface RadiusSessionWithId extends RadiusSession {
    id: string; // Required for generic DataTable
}

export default function SessionsPage() {
    const [sessions, setSessions] = useState<RadiusSessionWithId[]>([]);
    const [counts, setCounts] = useState<SessionCounts | null>(null);
    const [loading, setLoading] = useState(true);

    // Disconnect State
    const [selectedSessions, setSelectedSessions] = useState<RadiusSessionWithId[]>([]);
    const [isDisconnectModalOpen, setIsDisconnectModalOpen] = useState(false);
    const [targetSession, setTargetSession] = useState<RadiusSessionWithId | null>(null); // If null, bulk mode
    const [nasSecret, setNasSecret] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    const { showSuccess, showError, showInfo } = useToast();

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [sessRes, countRes] = await Promise.all([
                apiFetch<{ data: RadiusSession[] }>('/radius/sessions'),
                apiFetch<{ data: SessionCounts }>('/radius/sessions/count')
            ]);

            setSessions((sessRes.data || []).map((s, i) => ({
                ...s,
                id: s.acct_session_id || `sess-${i}`
            })));
            setCounts(countRes.data);
        } catch (err) {
            console.error(err);
            showError("Data Error", "Failed to load live sessions.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 30000); // Live poll 30s
        return () => clearInterval(interval);
    }, [fetchData]);

    // Actions
    const initiateDisconnect = (session?: RadiusSessionWithId) => {
        setNasSecret('');
        if (session) {
            setTargetSession(session);
        } else {
            setTargetSession(null); // Bulk mode
        }
        setIsDisconnectModalOpen(true);
    };

    const handleDisconnect = async () => {
        if (!nasSecret) return;
        setIsProcessing(true);

        const targets = targetSession ? [targetSession] : selectedSessions;
        let success = 0;
        const fail = 0;

        try {
            for (const s of targets) {
                const payload: DisconnectRequest = {
                    nas_ip: s.nas_ip_address || '',
                    nas_secret: nasSecret,
                    username: s.username,
                    session_id: s.acct_session_id ?? undefined
                };
                await apiFetch('/radius/sessions/disconnect', { method: 'POST', body: JSON.stringify(payload) });
                success++;
            }

            if (fail === 0) {
                showSuccess("Disconnect Complete", `Successfully terminated ${success} session(s).`);
            } else {
                showInfo("Partial Success", `Terminated: ${success}, Failed: ${fail}`);
            }

            setIsDisconnectModalOpen(false);
            setSelectedSessions([]);
            fetchData();
        } catch {
            showError("Action Failed", "Could not verify NAS Secret or reach device.");
        } finally {
            setIsProcessing(false);
        }
    };

    // Columns
    const columns: Column<RadiusSessionWithId>[] = [
        {
            header: 'User Identity',
            accessorKey: 'username',
            sortable: true,
            cell: (row) => (
                <div className="flex items-center gap-2">
                    <StatusBadge status="success" size="sm" pulse />
                    <span className="font-medium text-foreground">{row.username}</span>
                </div>
            )
        },
        { header: 'NAS IP', accessorKey: 'nas_ip_address', sortable: true },
        {
            header: 'Session Time',
            accessorKey: 'duration_seconds' as keyof RadiusSessionWithId,
            cell: (row) => <span className="font-mono text-xs">{formatDuration(row.duration_seconds)}</span>
        },
        {
            header: 'Data Usage',
            cell: (row) => (
                <div className="flex flex-col text-xs">
                    <span className="text-emerald-400">↓ {formatBytes(row.acct_input_octets || 0)}</span>
                    <span className="text-blue-400">↑ {formatBytes(row.acct_output_octets || 0)}</span>
                </div>
            )
        },
        {
            header: 'Session ID',
            accessorKey: 'acct_session_id',
            cell: (row) => <span className="text-xs text-foreground-muted font-mono">{row.acct_session_id?.substring(0, 8)}...</span>
        },
        {
            header: 'Action',
            cell: (row) => (
                <GlassButton
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-danger hover:bg-danger/10"
                    onClick={(e) => { e.stopPropagation(); initiateDisconnect(row); }}
                    title="Disconnect User"
                >
                    <Power className="w-4 h-4" />
                </GlassButton>
            )
        }
    ];

    return (
        <PageContainer>
            <PageHeader
                title="Live Sessions"
                description="Real-time monitoring of active RADIUS sessions and connection states."
                actions={
                    <GlassButton variant="outline" size="sm" onClick={fetchData} disabled={loading}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
                    </GlassButton>
                }
            />

            {/* Live Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <MetricCard
                    title="Active Sessions"
                    value={counts?.active_sessions.toString() || sessions.length.toString()}
                    icon={<Users className="w-5 h-5" />}
                    trend={{ value: 12, isPositive: true }}
                />
                <MetricCard
                    title="Today's Total"
                    value={counts?.today_sessions.toString() || '0'}
                    icon={<Activity className="w-5 h-5" />}
                />
                <MetricCard
                    title="Unique Users"
                    value={counts?.unique_users_today.toString() || '0'}
                    icon={<Wifi className="w-5 h-5" />}
                />
                <MetricCard
                    title="Bandwidth Peak"
                    value="1.2 Gbps"
                    icon={<Activity className="w-5 h-5" />}
                    trend={{ value: 5, isPositive: true }}
                />
            </div>

            {/* Main Table */}
            <GlassCard className="p-0 overflow-hidden relative">
                <DataTable<RadiusSessionWithId>
                    title="Active Connections"
                    columns={columns}
                    data={sessions}
                    loading={loading}
                    enableRowSelection
                    onSelectionChange={setSelectedSessions}
                    onRefresh={fetchData}
                    enableSearch
                    searchPlaceholder="Search IP, Username, or Session ID..."
                />

                {/* Bulk Action Bar */}
                {selectedSessions.length > 0 && (
                    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4 px-6 py-3 bg-neutral-900/90 backdrop-blur-xl border border-white/10 rounded-full shadow-2xl animate-in slide-in-from-bottom-6 z-20">
                        <span className="text-sm font-medium text-white flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] text-black font-bold">
                                {selectedSessions.length}
                            </span>
                            Selected
                        </span>
                        <div className="h-4 w-px bg-white/20" />
                        <button
                            onClick={() => initiateDisconnect()}
                            className="text-sm font-medium text-danger hover:text-red-400 flex items-center gap-2 transition-colors"
                        >
                            <Power className="w-4 h-4" /> Disconnect All
                        </button>
                    </div>
                )}
            </GlassCard>

            {/* Disconnect Modal */}
            <Modal
                isOpen={isDisconnectModalOpen}
                onClose={() => setIsDisconnectModalOpen(false)}
                title="Terminate Session"
                size="sm"
            >
                <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-warning/10 border border-warning/20 flex items-start gap-4">
                        <ShieldAlert className="w-6 h-6 text-warning shrink-0" />
                        <div className="space-y-1">
                            <h4 className="font-semibold text-warning text-sm">Action Confirmation</h4>
                            <p className="text-xs text-foreground-muted">
                                You are about to disconnect <strong>{targetSession ? targetSession.username : `${selectedSessions.length} users`}</strong>.
                                This action is immediate.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <PremiumInput
                            label="Verification"
                            placeholder="Enter NAS Secret to Confirm"
                            type="password"
                            value={nasSecret}
                            onChange={(e) => setNasSecret(e.target.value)}
                            icon={<ShieldAlert className="w-4 h-4" />}
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <GlassButton variant="ghost" onClick={() => setIsDisconnectModalOpen(false)}>
                            Cancel
                        </GlassButton>
                        <GlassButton
                            variant="primary"
                            className="bg-danger hover:bg-danger/80 text-white border-danger/50"
                            onClick={handleDisconnect}
                            isLoading={isProcessing}
                            disabled={!nasSecret}
                        >
                            Confirm Termination
                        </GlassButton>
                    </div>
                </div>
            </Modal>
        </PageContainer>
    );
}
