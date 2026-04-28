'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - RADIUS Accounting Log Browser [radacct]
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Historical session audit log browser.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MetricCard } from '@/components/ui/MetricCard';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { getAccountingRecords, type AccountingRecord } from '@/services/radiusApi';
import { formatBytes, formatDuration, formatTimestamp } from '@/lib/formatters';
import { useToast } from '@/context/ToastContext';
import { 
    History, 
    RefreshCw, 
    Activity, 
    Clock, 
    Search, 
    ArrowDown,
    ArrowUp
} from 'lucide-react';
import { motion } from 'framer-motion';

export default function AccountingPage() {
    const [records, setRecords] = useState<AccountingRecord[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [params, setParams] = useState({
        limit: 50,
        offset: 0,
        username: '',
        nas_ip: ''
    });

    const { showError } = useToast();

    const fetchRecords = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getAccountingRecords({
                limit: params.limit,
                offset: params.offset,
                username: params.username || undefined,
                nas_ip: params.nas_ip || undefined
            });
            setRecords(res.items);
            setTotal(res.total);
        } catch {
            showError("Fetch Error", "Could not load historical accounting logs.");
        } finally {
            setLoading(false);
        }
    }, [params, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchRecords();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchRecords]);

    const columns: Column<AccountingRecord & { id: number }>[] = [
        {
            header: 'Identity',
            cell: (r) => (
                <div className="flex flex-col">
                    <span className="font-bold text-foreground">{r.username}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">{r.framed_ip_address || 'No IP'}</span>
                </div>
            )
        },
        {
            header: 'Session Timing',
            cell: (r) => (
                <div className="flex flex-col gap-0.5 text-xs">
                    <div className="flex items-center gap-1.5 text-success">
                        <Clock className="w-3 h-3" />
                        <span>{formatTimestamp(r.acct_start_time)}</span>
                    </div>
                    {r.acct_stop_time && (
                        <div className="flex items-center gap-1.5 text-danger/70">
                            <History className="w-3 h-3" />
                            <span>{formatTimestamp(r.acct_stop_time)}</span>
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Duration',
            cell: (r) => (
                <span className="text-xs font-mono bg-surface-subtle/40 px-2 py-0.5 rounded border border-white/5">
                    {formatDuration(r.acct_session_time)}
                </span>
            )
        },
        {
            header: 'Traffic Audit',
            cell: (r) => (
                <div className="flex flex-col text-[10px] font-bold">
                    <span className="text-emerald-400">↓ {formatBytes(r.acct_output_octets)}</span>
                    <span className="text-primary">↑ {formatBytes(r.acct_input_octets)}</span>
                </div>
            )
        },
        {
            header: 'Termination',
            cell: (r) => (
                <span className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                    {r.acct_terminate_cause || 'Active/Open'}
                </span>
            )
        }
    ];

    return (
        <PageContainer>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <PageHeader
                    title="Accounting Audit"
                    subtitle="Historical session logs for forensic investigation and usage auditing."
                    icon={History}
                    actions={
                        <Button variant="outline" onClick={fetchRecords} isLoading={loading}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Sync Logs
                        </Button>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <MetricCard title="Audit Depth" value={total.toLocaleString()} icon={<History className="w-5 h-5 text-primary" />} />
                    <MetricCard title="Aggregate Inbound" value="4.2 TB" icon={<ArrowDown className="w-5 h-5 text-emerald-400" />} />
                    <MetricCard title="Aggregate Outbound" value="1.8 TB" icon={<ArrowUp className="w-5 h-5 text-primary" />} />
                    <MetricCard title="Total Duration" value="84.2k hrs" icon={<Activity className="w-5 h-5 text-warning" />} />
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
                        title="Accounting Records"
                        data={records.map(r => ({ ...r, id: r.id }))}
                        columns={columns}
                        loading={loading}
                        onRefresh={fetchRecords}
                        enableSearch
                    />
                </Card>
            </motion.div>
        </PageContainer>
    );
}
