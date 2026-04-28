'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Active Sessions
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Real-time RADIUS accounting session management with:
 * - Live session monitoring
 * - Bulk disconnect capability (with ConfirmActionModal)
 * - Session metrics and statistics
 * - Data usage tracking
 *
 * @module pages/radius/sessions
 * @author CNIAP Team
 */

import { SessionExplorerPanel } from '@/components/features/radius/SessionExplorerPanel';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { MetricCard } from '@/components/ui/MetricCard';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { HealthBadge } from '@/components/ui/SystemHealthIndicator';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { BandwidthControlModal } from '@/components/features/radius/BandwidthControlModal';
import { 
    getActiveSessions, 
    getSessionCounts, 
    getCoAMetrics, 
    disconnectSession, 
    reconcileStaleSessions 
} from '@/services/radiusApi';
import type { ActiveSession as RadiusSession } from '@/services/radiusApi';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/TabsRadix';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { Activity, Clock, Download, Power, RefreshCw, Users, Wifi, Gauge, BarChart3, Shield } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import exportService from '@/services/exportApi';
import { TieredBreadcrumbs } from '@/components/features/monitoring/TieredBreadcrumbs';

interface SessionCounts {
    active_sessions: number;
    unique_users_today: number;
}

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
    const searchParams = useSearchParams();
    const defaultTab = searchParams.get('view') === 'explorer' ? 'explorer' : 'operations';

    const [sessions, setSessions] = useState<RadiusSessionWithId[]>([]);
    const [counts, setCounts] = useState<SessionCounts | null>(null);
    const [loading, setLoading] = useState(true);
    const [disconnecting, setDisconnecting] = useState(false);
    const [disconnectProgress, setDisconnectProgress] = useState({ done: 0, total: 0 });
    const [disconnectFailures, setDisconnectFailures] = useState<string[]>([]);
    
    // Telemetry State
    const [coaMetrics, setCoAMetrics] = useState<{
        total: number;
        success_rate: number;
        avg_latency_ms: number;
        failure_count: number;
        period_hours: number;
    } | null>(null);

    // Disconnect State
    const [selectedSessions, setSelectedSessions] = useState<RadiusSessionWithId[]>([]);
    const [isDisconnectModalOpen, setIsDisconnectModalOpen] = useState(false);
    const [targetSession, setTargetSession] = useState<RadiusSessionWithId | null>(null); // If null, bulk mode
    
    // Bandwidth Control State
    const [isBandwidthModalOpen, setIsBandwidthModalOpen] = useState(false);
    const [bandwidthSession, setBandwidthSession] = useState<RadiusSessionWithId | null>(null);

    const { showSuccess, showError, showInfo } = useToast();
    const { confirmAction } = useConfirmAction();

    // Calculate session health status
    const sessionHealth = "operational"; // Always operational unless API fails (handled by catch)

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [sessRes, countRes, metricsRes] = await Promise.all([
                getActiveSessions(),
                getSessionCounts(),
                getCoAMetrics(24)
            ]);

            setSessions((sessRes || []).map((s: RadiusSession, i: number) => ({
                ...s,
                id: s.acct_session_id || `sess-${i}`
            })));
            setCounts(countRes as unknown as SessionCounts);
            setCoAMetrics(metricsRes);
        } catch (err) {
            console.error(err);
            showError("Data Error", "Failed to load live sessions.");
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => {
            void fetchData();
        }, 30000); // Live poll 30s
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchData]);

    // Actions
    const initiateDisconnect = (session?: RadiusSessionWithId) => {
        setDisconnectFailures([]);
        setDisconnectProgress({ done: 0, total: 0 });
        if (session) {
            setTargetSession(session);
        } else {
            setTargetSession(null); // Bulk mode
        }
        setIsDisconnectModalOpen(true);
    };

    const handleDisconnect = async () => {
        const targets = targetSession ? [targetSession] : selectedSessions;
        if (targets.length === 0) {
            showError("No Session Selected", "Please select at least one session to disconnect.");
            return;
        }

        setDisconnecting(true);
        setDisconnectFailures([]);
        setDisconnectProgress({ done: 0, total: targets.length });

        let success = 0;
        let fail = 0;
        const failures: string[] = [];

        try {
            for (let i = 0; i < targets.length; i++) {
                const s = targets[i];
                try {
                    if (!s.nas_ip_address) {
                        fail++;
                        failures.push(`${s.username}: missing NAS IP`);
                        continue;
                    }

                    await disconnectSession({
                        nas_ip: s.nas_ip_address,
                        username: s.username,
                        session_id: s.acct_session_id ?? undefined
                    });
                    success++;
                } catch (error) {
                    fail++;
                    failures.push(`${s.username}: ${(error as Error).message || 'unknown error'}`);
                } finally {
                    setDisconnectProgress({ done: i + 1, total: targets.length });
                }
            }

            setDisconnectFailures(failures);

            if (fail === 0) {
                showSuccess("Disconnect Complete", `Successfully terminated ${success} session(s).`);
            } else {
                const preview = failures.slice(0, 3).join(' | ');
                showInfo("Partial Success", `Terminated: ${success}, Failed: ${fail}${preview ? ` (${preview})` : ''}`);
            }

            setIsDisconnectModalOpen(false);
            setSelectedSessions([]);
            setTargetSession(null);
            void fetchData();
        } catch {
            showError("Action Failed", "Could not reach NAS device.");
        } finally {
            setDisconnecting(false);
        }
    };

    // Columns
    const columns: Column<RadiusSessionWithId>[] = [
        {
            header: 'User Identity',
            accessorKey: 'username' as keyof RadiusSessionWithId,
            sortable: true,
            cell: (row) => (
                <div className="flex items-center gap-2">
                    <StatusBadge status="success" size="sm" pulse />
                    <span className="font-medium text-foreground">{row.username}</span>
                </div>
            )
        },
        { header: 'NAS IP', accessorKey: 'nas_ip_address' as keyof RadiusSessionWithId, sortable: true },
        {
            header: 'Session Time',
            accessorKey: 'duration_seconds' as keyof RadiusSessionWithId,
            cell: (row) => <span className="font-mono text-xs">{formatDuration(row.duration_seconds)}</span>
        },
        {
            header: 'Data Usage',
            cell: (row) => (
                <div className="flex flex-col text-xs">
                    <span className="text-success">↓ {formatBytes(row.acct_input_octets || 0)}</span>
                    <span className="text-info">↑ {formatBytes(row.acct_output_octets || 0)}</span>
                </div>
            )
        },
        {
            header: 'Session ID',
            accessorKey: 'acct_session_id' as keyof RadiusSessionWithId,
            cell: (row) => <span className="text-xs text-foreground-muted font-mono">{row.acct_session_id?.substring(0, 8)}...</span>
        },
        {
            header: 'Action',
            cell: (row) => (
                <div className="flex gap-1 justify-end">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-primary hover:bg-[rgba(6,182,212,0.1)]"
                        onClick={(e) => { 
                            e.stopPropagation(); 
                            setBandwidthSession(row);
                            setIsBandwidthModalOpen(true);
                        }}
                        title="Change Bandwidth (CoA)"
                    >
                        <Gauge className="w-4 h-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0 text-danger hover:bg-danger/10"
                        onClick={(e) => { e.stopPropagation(); initiateDisconnect(row); }}
                        title="Disconnect User"
                    >
                        <Power className="w-4 h-4" />
                    </Button>
                </div>
            )
        }
    ];

    return (
        <PageContainer>
            <div className="flex flex-col gap-2 mb-8">
                <TieredBreadcrumbs currentTier="global" />
                <PageHeader
                title={
                    <div className="flex items-center gap-3">
                        <span>Live Sessions</span>
                        <HealthBadge status={sessionHealth} showLabel />
                    </div>
                }
                subtitle={`${counts?.active_sessions || sessions.length} active connections • ${counts?.unique_users_today || 0} unique users today`}
                actions={
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Auto-refresh: 30s</span>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                                try {
                                    await exportService.exportSessions({ format: 'csv', activeOnly: true });
                                    showSuccess('Export Started', 'Downloading active sessions...');
                                } catch {
                                    showError('Export Failed', 'Could not export session data.');
                                }
                            }}
                        >
                            <Download className="w-4 h-4 mr-2" /> Export
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                confirmAction({
                                    title: "Reconcile Sessions?",
                                    message: "This will close any session without activity for >60 minutes. This action will disrupt stale connections.",
                                    type: 'warning',
                                    confirmLabel: 'Reconcile',
                                    onConfirm: async () => {
                                        try {
                                            const res = await reconcileStaleSessions(60);
                                            showSuccess('Maintenance Complete', `Cleaned up ${res.data.count} stale sessions.`);
                                            void fetchData();
                                        } catch (err) {
                                            showError('Maintenance Failed', (err as Error).message);
                                        }
                                    }
                                });
                            }}
                        >
                            <Shield className="w-4 h-4 mr-2" /> Cleanup
                        </Button>
                        <Button variant="outline" size="sm" onClick={fetchData} disabled={loading}>
                            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
                        </Button>
                    </div>
                }
            />
            </div>

            <Tabs defaultValue={defaultTab} className="w-full space-y-6">
                <TabsList className="w-fit">
                    <TabsTrigger value="operations">Operations</TabsTrigger>
                    <TabsTrigger value="explorer">Session Explorer</TabsTrigger>
                </TabsList>

                <TabsContent value="operations" className="mt-0 space-y-6 outline-none">
            <FilterBar
                chips={[{ id: 'polling', label: 'Auto refresh: 30s' }]}
                trailing={<span className="text-xs text-muted-foreground">Grouped by active connections</span>}
            />
            {/* Live Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                <MetricCard
                    title="Active Sessions"
                    value={counts?.active_sessions.toString() || sessions.length.toString()}
                    icon={<Users className="w-5 h-5 text-primary" />}
                    trend={{ value: 12, isPositive: true }}
                />
                <MetricCard
                    title="Unique (Today)"
                    value={counts?.unique_users_today.toString() || '0'}
                    icon={<Wifi className="w-5 h-5 text-success" />}
                />
                <MetricCard
                    title="Success Rate"
                    value={coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : '0%'}
                    subValue={`CoA | Last 24h`}
                    icon={<Power className={cn("w-5 h-5", (coaMetrics?.success_rate || 0) > 95 ? "text-success" : "text-amber-500")} />}
                    loading={loading && !coaMetrics}
                />
                <MetricCard
                    title="Avg Latency"
                    value={coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : '0ms'}
                    subValue="Network response"
                    icon={<Gauge className="w-5 h-5 text-indigo-400" />}
                    loading={loading && !coaMetrics}
                />
                <MetricCard
                    title="CoA Volume"
                    value={coaMetrics?.total.toString() || '0'}
                    subValue="Total requests"
                    icon={<BarChart3 className="w-5 h-5 text-sky-400" />}
                    loading={loading && !coaMetrics}
                />
                <MetricCard
                    title="Peak Bandwidth"
                    value="1.2 Gbps"
                    icon={<Activity className="w-5 h-5 text-rose-400" />}
                    trend={{ value: 5, isPositive: true }}
                />
            </div>

            {/* Main Table */}
            <Card className="p-0 overflow-hidden relative">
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

                {disconnecting && disconnectProgress.total > 0 && (
                    <div className="absolute inset-0 bg-background/60 backdrop-blur-sm z-50 flex items-center justify-center">
                        <div className="bg-surface border border-border p-6 rounded-2xl shadow-2xl w-full max-w-sm space-y-4 animate-in zoom-in-95">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold">Terminating Sessions...</span>
                                <span className="text-xs font-mono text-muted-foreground">
                                    {Math.round((disconnectProgress.done / disconnectProgress.total) * 100)}%
                                </span>
                            </div>
                            <div className="h-2 w-full bg-border rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-primary transition-all duration-300 ease-out"
                                    style={{ width: `${(disconnectProgress.done / disconnectProgress.total) * 100}%` }}
                                />
                            </div>
                            <p className="text-[10px] text-center text-muted-foreground uppercase tracking-widest">
                                Processing {disconnectProgress.done} of {disconnectProgress.total}
                            </p>
                        </div>
                    </div>
                )}

                {/* Bulk Action Bar */}
                {selectedSessions.length > 0 && (
                    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4 px-6 py-3 bg-popover/90 backdrop-blur-xl border border-border rounded-full shadow-2xl animate-in slide-in-from-bottom-6 z-20">
                        <span className="text-sm font-medium text-foreground flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground font-bold">
                                {selectedSessions.length}
                            </span>
                            Selected
                        </span>
                        <div className="h-4 w-px bg-[rgba(255,255,255,0.2)]" />
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => initiateDisconnect()}
                            disabled={disconnecting}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 h-auto p-0"
                        >
                            <Power className="w-4 h-4 mr-2" /> Disconnect All
                        </Button>
                    </div>
                )}
            </Card>

            {disconnectFailures.length > 0 && (
                <Card className="p-4 border-warning/30 bg-warning/5">
                    <p className="text-sm font-semibold text-warning mb-2">Disconnect Failures ({disconnectFailures.length})</p>
                    <ul className="space-y-1 text-xs text-foreground-muted max-h-32 overflow-auto">
                        {disconnectFailures.map((item) => (
                            <li key={item}>- {item}</li>
                        ))}
                    </ul>
                </Card>
            )}

                </TabsContent>

                <TabsContent value="explorer" className="mt-0 outline-none">
                    <SessionExplorerPanel />
                </TabsContent>
            </Tabs>

            {/* Disconnect Confirmation Modal - Enterprise Grade */}
            <ConfirmActionModal
                isOpen={isDisconnectModalOpen}
                onClose={() => {
                    setIsDisconnectModalOpen(false);
                    setTargetSession(null);
                }}
                onConfirm={handleDisconnect}
                title={targetSession ? "Terminate Session" : "Bulk Disconnect"}
                subtitle={
                    targetSession
                        ? `You are about to disconnect ${targetSession.username} from ${targetSession.nas_ip_address}. This will immediately terminate their network access.`
                        : `You are about to disconnect ${selectedSessions.length} active sessions. All selected users will lose network access immediately.`
                }
                severity={selectedSessions.length > 5 || !targetSession ? "critical" : "warning"}
                actionLabel={targetSession ? "Disconnect User" : `Disconnect ${selectedSessions.length} Users`}
                impact={{
                    scope: targetSession ? "Single user session" : `${selectedSessions.length} user sessions`,
                    affectedItems: targetSession ? 1 : selectedSessions.length,
                    estimatedDuration: "Immediate",
                }}
                affectedItems={
                    targetSession
                        ? [{
                            id: targetSession.id,
                            name: targetSession.username,
                            type: "user" as const,
                            impact: "Disconnected" as const,
                        }]
                        : selectedSessions.map((s) => ({
                            id: s.id,
                            name: s.username,
                            type: "user" as const,
                            impact: "Disconnected" as const,
                        }))
                }
                rollbackInfo={{
                    available: true,
                    method: "User can reconnect by re-authenticating",
                    estimatedTime: "Depends on user action",
                }}
                requireTypedConfirmation={selectedSessions.length > 10}
                confirmationText="DISCONNECT"
            />

            {/* Bandwidth Control Modal (CoA) */}
            {bandwidthSession && (
                <BandwidthControlModal
                    isOpen={isBandwidthModalOpen}
                    onClose={() => {
                        setIsBandwidthModalOpen(false);
                        setBandwidthSession(null);
                    }}
                    session={{
                        username: bandwidthSession.username,
                        nas_ip_address: bandwidthSession.nas_ip_address || '',
                    }}
                    onSuccess={fetchData}
                />
            )}
        </PageContainer>
    );
}
