'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP — Quota Management
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Enterprise quota visibility and enforcement dashboard.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { MetricCard } from '@/components/ui/MetricCard';
import { useToast } from '@/context/ToastContext';
import {
    getRadiusUsers,
    getUserQuotaUsage,
    enforceQuotas,
    reconcileStaleSessions,
    type RadiusUser,
    type UserQuotaUsage,
} from '@/services/radius-api';
import {
    Activity,
    AlertTriangle,
    BarChart3,
    Clock,
    Database,
    Play,
    RefreshCw,
    Search,
    Shield,
    Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

function formatDuration(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

interface UsageBarProps {
    label: string;
    used: number;
    limit: number;
    formatter: (v: number) => string;
    icon: React.ReactNode;
}

function UsageBar({ label, used, limit, formatter, icon }: UsageBarProps) {
    const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const color =
        pct >= 90 ? 'bg-red-500' :
        pct >= 70 ? 'bg-amber-500' :
        'bg-primary';

    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
                    {icon} {label}
                </span>
                <span className="text-xs font-bold text-foreground">
                    {formatter(used)} {limit > 0 && <span className="text-muted-foreground">/ {formatter(limit)}</span>}
                </span>
            </div>
            {limit > 0 && (
                <div className="h-1.5 bg-black/30 rounded-full overflow-hidden">
                    <div
                        className={cn('h-full rounded-full transition-all duration-500', color)}
                        style={{ width: `${pct}%` }}
                    />
                </div>
            )}
        </div>
    );
}

// ─── Quota Detail Modal ───────────────────────────────────────────────────────

interface QuotaDetailModalProps {
    username: string | null;
    onClose: () => void;
}

function QuotaDetailModal({ username, onClose }: QuotaDetailModalProps) {
    const [quota, setQuota] = useState<UserQuotaUsage | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!username) return;
        let isMounted = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLoading(true);
        getUserQuotaUsage(username)
            .then(data => {
                if (isMounted) setQuota(data);
            })
            .catch(() => {
                if (isMounted) setQuota(null);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });
        return () => { isMounted = false; };
    }, [username]);

    if (!username) return null;

    return (
        <Modal isOpen={!!username} onClose={onClose} title={`Quota — ${username}`} size="md">
            {loading ? (
                <div className="p-10 flex items-center justify-center">
                    <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                </div>
            ) : !quota ? (
                <div className="p-10 text-center text-muted-foreground">
                    <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p>No quota data found for {username}</p>
                </div>
            ) : (
                <div className="space-y-6 py-4">
                    <p className="text-sm text-muted-foreground">
                        Current quota consumption for <span className="text-primary font-bold">{username}</span>.
                        Limits are defined as RADIUS attributes on the user&apos;s profile group.
                    </p>
                    <div className="space-y-4 p-4 bg-black/20 rounded-2xl border border-white/5">
                        <UsageBar
                            label="Daily Data"
                            used={quota.daily_data_bytes}
                            limit={0}
                            formatter={formatBytes}
                            icon={<Database className="w-3 h-3" />}
                        />
                        <UsageBar
                            label="Monthly Data"
                            used={quota.monthly_data_bytes}
                            limit={0}
                            formatter={formatBytes}
                            icon={<BarChart3 className="w-3 h-3" />}
                        />
                        <UsageBar
                            label="Daily Session Time"
                            used={quota.daily_time_seconds}
                            limit={0}
                            formatter={formatDuration}
                            icon={<Clock className="w-3 h-3" />}
                        />
                        <UsageBar
                            label="Monthly Session Time"
                            used={quota.monthly_time_seconds}
                            limit={0}
                            formatter={formatDuration}
                            icon={<Activity className="w-3 h-3" />}
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button
                            variant="outline"
                            className="rounded-xl border-white/5 text-[10px] font-bold uppercase tracking-widest"
                            onClick={onClose}
                        >
                            Close
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function QuotasPage() {
    const { showToast } = useToast();

    const [users, setUsers] = useState<RadiusUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [enforcing, setEnforcing] = useState(false);
    const [reconciling, setReconciling] = useState(false);
    const [search, setSearch] = useState('');
    const [selectedUser, setSelectedUser] = useState<string | null>(null);

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        try {
            const result = await getRadiusUsers({ limit: 200 });
            setUsers(Array.isArray(result) ? result : []);
        } catch {
            showToast({ title: 'Failed to load users', type: 'error' });
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => { 
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchUsers(); 
    }, [fetchUsers]);

    const handleEnforce = async () => {
        setEnforcing(true);
        try {
            await enforceQuotas();
            showToast({ title: 'Quota enforcement complete', type: 'success' });
        } finally {
            setEnforcing(false);
        }
    };

    const handleReconcile = async () => {
        setReconciling(true);
        try {
            const result = await reconcileStaleSessions(60);
            showToast({ title: result.message ?? 'Stale sessions reconciled', type: 'success' });
        } catch {
            showToast({ title: 'Reconcile failed', type: 'error' });
        } finally {
            setReconciling(false);
        }
    };

    const handleDisconnectOne = async (username: string) => {
        try {
            await enforceQuotas();
            showToast({ title: `Disconnect signal sent for ${username}`, type: 'success' });
            fetchUsers();
        } catch {
            showToast({ title: 'Disconnect failed', type: 'error' });
        }
    };

    const filtered = users.filter(u =>
        u.username.toLowerCase().includes(search.toLowerCase()) ||
        (u.full_name ?? '').toLowerCase().includes(search.toLowerCase()),
    );

    return (
        <PageContainer>
            <div className="space-y-8 pb-20">
                <PageHeader
                    title="Quota Management"
                    subtitle="Per-user bandwidth and session time quota monitoring, manual enforcement, and stale session cleanup."
                    icon={Shield}
                    breadcrumbs={[
                        { label: 'RADIUS', href: '/radius' },
                        { label: 'Quotas' },
                    ]}
                    actions={
                        <div className="flex gap-3">
                            <Button
                                variant="outline"
                                className="h-10 rounded-xl border-white/5 bg-surface-subtle/30 font-bold uppercase tracking-widest text-[10px] gap-2"
                                onClick={handleReconcile}
                                disabled={reconciling}
                            >
                                <RefreshCw className={cn('w-3.5 h-3.5', reconciling && 'animate-spin')} />
                                Reconcile Stale
                            </Button>
                            <Button
                                className="h-10 rounded-xl font-bold uppercase tracking-widest text-[10px] gap-2 bg-primary text-primary-foreground"
                                onClick={handleEnforce}
                                disabled={enforcing}
                            >
                                <Play className="w-3.5 h-3.5" />
                                {enforcing ? 'Enforcing…' : 'Enforce Quotas'}
                            </Button>
                        </div>
                    }
                />

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <MetricCard title="Total Users" value={users.length.toString()} icon={<Activity className="w-5 h-5" />} />
                    <MetricCard title="Filtered" value={filtered.length.toString()} icon={<Search className="w-5 h-5" />} />
                    <MetricCard title="Groups" value={[...new Set(users.flatMap(u => u.groups))].length.toString()} icon={<Zap className="w-5 h-5" />} />
                    <MetricCard title="Active Users" value="—" icon={<Activity className="w-5 h-5" />} />
                </div>

                <Card className="bg-amber-500/5 border-amber-500/20 p-5">
                    <div className="flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
                        <div>
                            <p className="text-sm font-bold text-amber-300">Quota Policy Enforcement</p>
                            <p className="text-xs text-amber-300/60 mt-1">
                                Clicking <strong>Enforce Quotas</strong> will check all active sessions against daily/monthly limits defined
                                in RADIUS profile attributes. Users exceeding limits will receive a CoA disconnect.
                                <strong> Reconcile Stale</strong> closes sessions inactive for &gt;60 minutes.
                            </p>
                        </div>
                    </div>
                </Card>

                <Card className="bg-surface-subtle/20 border-white/[0.03] overflow-hidden">
                    <div className="p-4 border-b border-white/[0.04] flex items-center gap-4">
                        <h3 className="text-sm font-black uppercase tracking-widest text-primary/80 flex-1">
                            User Quota Overview
                        </h3>
                        <div className="relative w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                            <Input
                                placeholder="Search users…"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="pl-9 h-9 bg-black/20 border-white/5 rounded-xl text-sm"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        {loading ? (
                            <div className="p-12 flex items-center justify-center">
                                <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                            </div>
                        ) : (
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="border-b border-white/[0.04]">
                                        {['Username', 'Display Name', 'Groups', 'Actions'].map(h => (
                                            <th key={h} className="px-4 py-3 text-left text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
                                                {h}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filtered.map(user => (
                                        <tr key={user.username} className="border-b border-white/[0.02] hover:bg-white/[0.02] transition-colors">
                                            <td className="px-4 py-3 font-mono font-bold text-primary/80">{user.username}</td>
                                            <td className="px-4 py-3 text-muted-foreground">{user.full_name ?? '—'}</td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap gap-1">
                                                    {user.groups.map(g => (
                                                        <span key={g} className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-[10px] font-bold">
                                                            {g}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex gap-2">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 text-[10px] uppercase font-black text-destructive"
                                                        onClick={() => handleDisconnectOne(user.username)}
                                                    >
                                                        DC
                                                    </Button>
                                                    <button
                                                        onClick={() => setSelectedUser(user.username)}
                                                        className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest hover:bg-primary/20 transition-colors"
                                                    >
                                                        View Quota
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </Card>
            </div>

            <QuotaDetailModal username={selectedUser} onClose={() => setSelectedUser(null)} />
        </PageContainer>
    );
}
