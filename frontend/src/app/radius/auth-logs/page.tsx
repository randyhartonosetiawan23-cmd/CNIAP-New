'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Authentication Log Browser [radpostauth]
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Real-time visibility into authentication policy enforcement.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MetricCard } from '@/components/ui/MetricCard';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { getAuthLogs, type PostAuthLog } from '@/services/radiusApi';
import { formatTimestamp } from '@/lib/formatters';
import { useToast } from '@/context/ToastContext';
import { 
    ShieldCheck, 
    RefreshCw, 
    Activity, 
    ShieldAlert, 
    XCircle,
    CheckCircle,
    Search,
    Download
} from 'lucide-react';
import { motion } from 'framer-motion';

export default function AuthLogsPage() {
    const [logs, setLogs] = useState<PostAuthLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [params, setParams] = useState({
        limit: 50,
        offset: 0,
        username: '',
        reply: '' as "accept" | "reject" | "challenge" | ""
    });

    const { showError, showSuccess } = useToast();

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getAuthLogs({
                limit: params.limit,
                offset: params.offset,
                username: params.username || undefined,
                reply: params.reply || undefined
            });
            setLogs(res.items);
        } catch {
            showError("Fetch Error", "Could not load authentication logs.");
        } finally {
            setLoading(false);
        }
    }, [params, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchLogs();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchLogs]);

    const handleExport = () => {
        const rows = [
            ['Username', 'Reply', 'Details', 'Auth Date', 'NAS IP'],
            ...logs.map(l => [l.username, l.pass, l.reply, l.auth_date, l.nas_ip_address ?? '']),
        ];
        const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `auth_logs_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showSuccess('Export Complete', 'Audit log CSV has been generated.');
    };

    const columns: Column<PostAuthLog & { id: number }>[] = [
        {
            header: 'Identity',
            cell: (l) => (
                <div className="flex flex-col">
                    <span className="font-bold text-foreground">{l.username}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">{l.nas_ip_address || 'Unknown NAS'}</span>
                </div>
            )
        },
        {
            header: 'Status',
            cell: (l) => {
                const isAccept = l.pass?.toLowerCase().includes('accept');
                return (
                    <div className="flex items-center gap-2">
                        {isAccept ? (
                            <CheckCircle className="w-4 h-4 text-success" />
                        ) : (
                            <XCircle className="w-4 h-4 text-danger" />
                        )}
                        <span className={`text-[10px] font-black uppercase tracking-wider ${isAccept ? 'text-success' : 'text-danger'}`}>
                            {l.pass}
                        </span>
                    </div>
                );
            }
        },
        {
            header: 'Timestamp',
            cell: (l) => (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Activity className="w-3.5 h-3.5" />
                    <span>{formatTimestamp(l.auth_date)}</span>
                </div>
            )
        },
        {
            header: 'Diagnostic Reply',
            cell: (l) => (
                <span className="text-[10px] text-muted-foreground italic truncate max-w-[200px]">
                    {l.reply || 'No message'}
                </span>
            )
        }
    ];

    const rejectCount = logs.filter(l => !l.pass?.toLowerCase().includes('accept')).length;
    const acceptCount = logs.length - rejectCount;

    return (
        <PageContainer>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <PageHeader
                    title="Authentication Audit"
                    subtitle="Real-time visibility into authentication policy enforcement and security events."
                    icon={ShieldCheck}
                    actions={
                        <div className="flex items-center gap-3">
                            <Button variant="outline" size="sm" onClick={handleExport}>
                                <Download className="w-4 h-4 mr-2" /> Export
                            </Button>
                            <Button variant="default" size="sm" onClick={fetchLogs} isLoading={loading}>
                                <RefreshCw className="w-4 h-4 mr-2" /> Sync Events
                            </Button>
                        </div>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <MetricCard title="Total attempts (Page)" value={logs.length.toString()} icon={<Activity className="w-5 h-5 text-primary" />} />
                    <MetricCard title="Accepted" value={acceptCount.toString()} icon={<ShieldCheck className="w-5 h-5 text-success" />} />
                    <MetricCard title="Rejected" value={rejectCount.toString()} icon={<ShieldAlert className="w-5 h-5 text-danger" />} />
                    <MetricCard title="Failure Rate" value={`${Math.round((rejectCount / (logs.length || 1)) * 100)}%`} icon={<XCircle className="w-5 h-5 text-warning" />} />
                </div>

                <FilterBar
                    chips={params.username ? [{ id: 'user', label: `User: ${params.username}`, onRemove: () => setParams(p => ({ ...p, username: '' })) }] : []}
                >
                    <div className="flex flex-wrap gap-4 w-full">
                        <div className="relative group flex-1 min-w-[240px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input
                                placeholder="Search by username..."
                                className="w-full bg-surface-subtle/10 border border-white/5 rounded-xl py-2 pl-10 pr-4 outline-none focus:ring-1 focus:ring-primary/50"
                                value={params.username}
                                onChange={(e) => setParams(p => ({ ...p, username: e.target.value }))}
                            />
                        </div>
                    </div>
                </FilterBar>

                <Card className="p-0 overflow-hidden relative border border-white/5">
                    <DataTable
                        title="Authentication Events"
                        data={logs.map(l => ({ ...l, id: l.id }))}
                        columns={columns}
                        loading={loading}
                        onRefresh={fetchLogs}
                        enableSearch
                    />
                </Card>
            </motion.div>
        </PageContainer>
    );
}
