'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Audit & Security
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Enterprise audit log viewer and IP access rule management:
 * - Full activity logging with search/filter
 * - CSV export functionality
 * - IP whitelist/blacklist management
 * - Real-time security metrics
 * 
 * @module pages/audit
 * @author CNIAP Team
 */

import { Badge } from '@/components/ui/Badge';
// Note: Status component is actually exported from Badge
import type { Column } from '@/components/ui/DataTable';
import { DataTable } from '@/components/ui/DataTable';
import type { DateRange } from '@/components/ui/DateRangePicker';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Input } from '@/components/ui/Input';
import { TabPanel, Tabs, useTabs } from '@/components/ui/Tabs';
import { useToast } from '@/context/ToastContext';
import { auditService } from '@/services/audit-api';
import type { AuditLog, IpAccessRule } from '@/services/audit-api';
import { endOfDay, format, startOfDay, subDays } from 'date-fns';
import {
    Activity,
    AlertTriangle,
    CheckCircle,
    Clock,
    Download,
    FileText,
    Filter,
    Search,
    Shield
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

// =============================================================================
// AUDIT LOGS TAB
// =============================================================================

function AuditLogsTab() {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [dateRange, setDateRange] = useState<DateRange>({
        from: startOfDay(subDays(new Date(), 7)),
        to: endOfDay(new Date()),
    });
    const { showError } = useToast();

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const { data } = await auditService.getAuditLogs({
                limit: 100,
                action: searchQuery || undefined,
                start_date: dateRange.from?.toISOString(),
                end_date: dateRange.to?.toISOString(),
            });
            setLogs(data || []);
        } catch (err) {
            showError('Failed to fetch audit logs', (err as Error).message);
        } finally {
            setLoading(false);
        }
    }, [searchQuery, dateRange, showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchLogs();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchLogs]);


    const getActionBadge = (action: string) => {
        const actionLower = action.toLowerCase();
        if (actionLower.includes('create') || actionLower.includes('add')) {
            return <Badge variant="default" className="bg-[rgba(16,185,129,0.1)] text-emerald-400 border-[rgba(16,185,129,0.2)] hover:bg-[rgba(16,185,129,0.2)]">{action}</Badge>;
        }
        if (actionLower.includes('delete') || actionLower.includes('remove')) {
            return <Badge variant="destructive">{action}</Badge>;
        }
        if (actionLower.includes('update') || actionLower.includes('modify')) {
            return <Badge variant="warning">{action}</Badge>;
        }
        if (actionLower.includes('login') || actionLower.includes('auth')) {
            return <Badge variant="secondary">{action}</Badge>;
        }
        return <Badge variant="outline">{action}</Badge>;
    };

    const columns: Column<AuditLog>[] = [
        {
            header: 'Time',
            cell: (log: AuditLog) => (
                <div className="flex items-center gap-2 text-sm">
                    <Clock className="w-3 h-3 text-gray-400" />
                    <span className="text-gray-300">{format(new Date(log.timestamp), 'MMM d, HH:mm:ss')}</span>
                </div>
            ),
        },
        {
            header: 'User',
            cell: (log: AuditLog) => (
                <span className="font-medium text-white">{log.username || 'System'}</span>
            ),
        },
        {
            header: 'Action',
            cell: (log: AuditLog) => getActionBadge(log.action),
        },
        {
            header: 'Resource',
            cell: (log: AuditLog) => (
                <span className="text-gray-400">
                    {log.resource_type}{log.resource_id ? ` #${log.resource_id}` : ''}
                </span>
            ),
        },
        {
            header: 'IP Address',
            cell: (log: AuditLog) => (
                <span className="font-mono text-xs text-cyan-400">{log.ip_address || '-'}</span>
            ),
        },
        {
            header: 'Status',
            cell: (log: AuditLog) => (
                <div className="flex items-center gap-1">
                    {log.success ? (
                        <>
                            <CheckCircle className="w-4 h-4 text-emerald-400" />
                            <span className="text-emerald-400">Success</span>
                        </>
                    ) : (
                        <>
                            <AlertTriangle className="w-4 h-4 text-rose-400" />
                            <span className="text-rose-400">Failure</span>
                        </>
                    )}
                </div>
            ),
        },
    ];

    const exportLogs = () => {
        const csv = [
            ['Timestamp', 'User', 'Action', 'Resource', 'IP Address', 'Status'].join(','),
            ...logs.map(log => [
                log.timestamp,
                log.username || 'System',
                log.action,
                `${log.resource_type}${log.resource_id ? ' #' + log.resource_id : ''}`,
                log.ip_address || '',
                log.success ? 'Success' : 'Failure',
            ].join(','))
        ].join('\n');

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-logs-${format(new Date(), 'yyyy-MM-dd')}.csv`;
        a.click();
    };

    return (
        <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-50 max-w-md relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 z-10" />
                    <Input
                        type="text"
                        placeholder="Search by user, action, or resource..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10 h-10"
                    />
                </div>
                <DateRangePicker value={dateRange} onChange={setDateRange} />
                <Button
                    onClick={fetchLogs}
                    variant="secondary"
                    className="flex items-center gap-2"
                >
                    <Filter className="w-4 h-4" />
                    Apply
                </Button>
                <Button
                    onClick={exportLogs}
                    variant="default"
                    className="flex items-center gap-2"
                >
                    <Download className="w-4 h-4" />
                    Export CSV
                </Button>
            </div>

            <DataTable
                title="Audit Logs"
                data={logs}
                columns={columns}
                loading={loading}
                onRefresh={fetchLogs}
            />
        </div>
    );
}

// =============================================================================
// IP ACCESS RULES TAB
// =============================================================================

function IpRulesTab() {
    const [rules, setRules] = useState<IpAccessRule[]>([]);
    const [loading, setLoading] = useState(true);
    const { showError } = useToast();

    const fetchRules = useCallback(async () => {
        setLoading(true);
        try {
            const rulesData = await auditService.getIpRules();
            setRules(rulesData || []);
        } catch (err) {
            showError('Failed to fetch IP rules', (err as Error).message);
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchRules();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchRules]);

    const columns: Column<IpAccessRule>[] = [
        {
            header: 'IP Address',
            cell: (r: IpAccessRule) => (
                <span className="font-mono text-cyan-400">{r.ip_address}</span>
            ),
        },
        {
            header: 'Rule Type',
            cell: (r: IpAccessRule) => (
                <Badge variant={r.rule_type === 'whitelist' ? 'default' : 'destructive'}>
                    {r.rule_type.toUpperCase()}
                </Badge>
            ),
        },
        { header: 'Description', accessorKey: 'description' },
        {
            header: 'Status',
            cell: (r: IpAccessRule) => <Badge variant={r.is_active ? 'success' : 'destructive'}>{r.is_active ? 'Active' : 'Inactive'}</Badge>
        },
    ];

    return (
        <DataTable
            title="IP Access Rules"
            data={rules}
            columns={columns}
            loading={loading}
            onRefresh={fetchRules}
        />
    );
}

// =============================================================================
// MAIN PAGE
// =============================================================================

export default function AuditPage() {
    const { activeTab, setActiveTab } = useTabs('logs');

    const tabs = [
        { id: 'logs', label: 'Audit Logs', icon: <FileText className="w-4 h-4" /> },
        { id: 'ip-rules', label: 'IP Rules', icon: <Shield className="w-4 h-4" /> },
    ];

    return (
        <PageContainer>
            <PageHeader
                title="Audit & Security"
                subtitle="View audit logs and manage IP access rules"
                icon={Shield}
                breadcrumbs={[{ label: 'Security' }, { label: 'Audit' }]}
                actions={<Tabs tabs={tabs} defaultTab="logs" onChange={setActiveTab} />}
            />

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-blue-500/20">
                            <Activity className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">-</p>
                            <p className="text-sm text-gray-400">Events Today</p>
                        </div>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-red-500/20">
                            <AlertTriangle className="w-5 h-5 text-red-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">-</p>
                            <div className="text-sm text-gray-400">Compliance &amp; Security</div>
                        </div>
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[rgba(16,185,129,0.2)]">
                            <Shield className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-white">-</p>
                            <p className="text-sm text-gray-400">Active IP Rules</p>
                        </div>
                    </div>
                </Card>
            </div>

            {/* Tab Content */}
            <Card>
                <TabPanel value="logs" activeTab={activeTab}>
                    <AuditLogsTab />
                </TabPanel>
                <TabPanel value="ip-rules" activeTab={activeTab}>
                    <IpRulesTab />
                </TabPanel>
            </Card>
        </PageContainer>
    );
}
