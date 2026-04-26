'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Infrastructure Intelligence (Zabbix)
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Unified observability plane via Zabbix Engine integration.
 * - Real-time problem stream with AI-assisted insights
 * - Managed asset inventory and reachability status
 * - Historical incident analysis and RCA
 * - Kiosk mode support for NOC/SOC environments
 * 
 * @module pages/infrastructure/zabbix
 * @author CNIAP Team
 */

import { Card } from '@/components/ui/Card';
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { apiFetch } from '@/lib/api-client';
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    ExternalLink,
    RefreshCw,
    Server,
    Power,
    Search,
    History as HistoryIcon,
    Sparkles
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';

// =============================================================================
// TYPES
// =============================================================================

interface ZabbixProblem {
    eventid: string;
    objectid: string;
    name: string;
    severity: string;
    clock: string;
    hosts: { hostid: string; host: string; name: string }[];
}

interface ZabbixHostInterface {
    ip?: string;
    dns?: string;
    port?: string;
}

interface ZabbixHost {
    hostid: string;
    host: string;
    name: string;
    status: string; // "0" (Monitored) or "1" (Unmonitored)
    available: string; // "1" (Available), "2" (Unavailable)
    interfaces?: ZabbixHostInterface[];
}

interface MonitoringAlert {
    id: number;
    title: string;
    severity: string;
    status: string;
    host: string;
    triggered_at: string;
    description?: string;
    ai_insight?: string;
}

// =============================================================================
// ZABBIX PAGE
// =============================================================================

export default function ZabbixPage() {
    const [problems, setProblems] = useState<ZabbixProblem[]>([]);
    const [hosts, setHosts] = useState<ZabbixHost[]>([]);
    const [historyAlerts, setHistoryAlerts] = useState<MonitoringAlert[]>([]);
    const [, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [zabbixUrl] = useState(() => process.env.NEXT_PUBLIC_ZABBIX_URL || 'http://localhost:8080');
    const { showError, showSuccess } = useToast();
    const { confirmAction } = useConfirmAction();

    // View Mode: 'problems' | 'hosts' | 'history'
    const [activeTab, setActiveTab] = useState<'problems' | 'hosts' | 'history'>('problems');

    // Filters
    const [severityFilter, setSeverityFilter] = useState<string>('all');
    const [hostSearch, setHostSearch] = useState('');

    // Acknowledge Modal
    const [ackEventId, setAckEventId] = useState<string | null>(null);
    const [ackMessage, setAckMessage] = useState('');
    const [isAckSubmitting, setIsAckSubmitting] = useState(false);

    // Host Action State
    const [processingHostId, setProcessingHostId] = useState<string | null>(null);

    const fetchData = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setIsRefreshing(true);
        try {
            const [problemsData, hostsData, historyData] = await Promise.all([
                apiFetch<ZabbixProblem[]>('/zabbix/problems').catch(() => []),
                apiFetch<ZabbixHost[]>('/zabbix/hosts').catch(() => []),
                apiFetch<MonitoringAlert[]>('/monitoring/alerts?limit=50').catch(() => [])
            ]);
            setProblems(problemsData);
            setHosts(hostsData);
            setHistoryAlerts(historyData);
        } catch (err) {
            if (!silent) showError('Failed to fetch Zabbix data', (err as Error).message);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => {
            void fetchData(true);
        }, 30000); // Faster refresh for Ops
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchData]);

    // Actions
    const handleAcknowledge = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!ackEventId || !ackMessage.trim()) return;
        setIsAckSubmitting(true);
        try {
            await apiFetch(`/zabbix/problems/${ackEventId}/acknowledge`, {
                method: 'POST',
                body: JSON.stringify({ message: ackMessage, close: false }),
            });
            showSuccess('Problem acknowledged', 'The action has been recorded in Zabbix audit log.');
            setAckEventId(null);
            setAckMessage('');
            fetchData(true);
        } catch (err) {
            showError('Failed to acknowledge', (err as Error).message);
        } finally {
            setIsAckSubmitting(false);
        }
    };

    const toggleHostStatus = (host: ZabbixHost) => {
        const newStatus = host.status === '0' ? 1 : 0; // Toggle 0 <-> 1
        const action = newStatus === 0 ? 'Enable' : 'Disable';

        confirmAction({
            title: `${action} Monitoring?`,
            message: `Are you sure you want to ${action.toLowerCase()} monitoring for ${host.name}?`,
            type: 'warning',
            confirmLabel: action,
            onConfirm: async () => {
                setProcessingHostId(host.hostid);
                try {
                    await apiFetch(`/zabbix/hosts/${host.hostid}/status`, {
                        method: 'POST',
                        body: JSON.stringify({ status: newStatus }),
                    });
                    showSuccess(`Host ${action}d`, `Monitoring for ${host.name} updated.`);
                    // Optimistic update
                    setHosts(prev => prev.map(h => h.hostid === host.hostid ? { ...h, status: String(newStatus) } : h));
                } catch (err) {
                    showError('Action Failed', (err as Error).message);
                } finally {
                    setProcessingHostId(null);
                }
            }
        });
    };

    // Derived Data
    const filteredProblems = problems.filter(p =>
        severityFilter === 'all' || p.severity === severityFilter
    );

    const filteredHosts = hosts.filter(h =>
        h.name.toLowerCase().includes(hostSearch.toLowerCase()) ||
        h.host.includes(hostSearch)
    );

    const onlineHosts = hosts.filter(h => h.available === '1').length;
    const offlineHosts = hosts.filter(h => h.available === '2').length;

    // Constants
    const severityColors: Record<string, string> = {
        '0': 'bg-[rgba(2,6,23,0.1)] text-slate-400 border-[rgba(2,6,23,0.2)]',
        '1': 'bg-blue-500/10 text-blue-400 border-blue-500/20',
        '2': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        '3': 'bg-orange-500/10 text-orange-400 border-orange-500/20',
        '4': 'bg-red-500/10 text-red-400 border-red-500/20',
        '5': 'bg-red-500/20 text-red-500 border-red-500/30 animate-pulse',
    };

    const severityLabels: Record<string, string> = {
        '0': 'Not classified', '1': 'Information', '2': 'Warning',
        '3': 'Average', '4': 'High', '5': 'Disaster',
    };

    return (
        <PageContainer>
            <PageHeader
                title="Infrastructure Intelligence"
                subtitle="Unified observability plane via Zabbix Engine"
                icon={Activity}
                breadcrumbs={[{ label: 'Infrastructure' }, { label: 'Zabbix' }]}
                actions={
                    <div className="flex items-center gap-3">
                        <div className="bg-surface/40 backdrop-blur-md p-1 rounded-xl border border-[rgba(255,255,255,0.1)] flex items-center shadow-inner">
                            <Button
                                variant={activeTab === 'problems' ? 'default' : 'ghost'}
                                size="sm"
                                onClick={() => setActiveTab('problems')}
                                className={activeTab === 'problems' ? 'shadow-lg shadow-[rgba(79,70,229,0.2)]' : ''}
                            >
                                Alerts {problems.length > 0 && <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded-full bg-[rgba(255,255,255,0.2)]">{problems.length}</span>}
                            </Button>
                            <Button
                                variant={activeTab === 'hosts' ? 'default' : 'ghost'}
                                size="sm"
                                onClick={() => setActiveTab('hosts')}
                                className={activeTab === 'hosts' ? 'shadow-lg shadow-[rgba(79,70,229,0.2)]' : ''}
                            >
                                Hosts
                            </Button>
                            <Button
                                variant={activeTab === 'history' ? 'default' : 'ghost'}
                                size="sm"
                                onClick={() => setActiveTab('history')}
                                className={activeTab === 'history' ? 'shadow-lg shadow-[rgba(79,70,229,0.2)]' : ''}
                            >
                                History
                            </Button>
                        </div>
                        <Button
                            onClick={() => fetchData()}
                            disabled={isRefreshing}
                            size="sm"
                            variant="secondary"
                            isLoading={isRefreshing}
                        >
                            <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </div>
                }
            />

            {/* KPI Overlay */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card className="p-5 flex flex-col justify-between group hover:border-[rgba(16,185,129,0.3)] transition-all">
                    <div className="flex justify-between items-start">
                        <div className="p-2.5 rounded-lg bg-[rgba(16,185,129,0.1)] text-emerald-400 group-hover:bg-[rgba(16,185,129,0.2)] transition-colors border border-[rgba(16,185,129,0.1)]">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-widest bg-[rgba(16,185,129,0.05)] px-2 py-0.5 rounded-full border border-[rgba(16,185,129,0.1)]">ONLINE</span>
                    </div>
                    <div className="mt-4">
                        <h3 className="text-3xl font-bold text-white tracking-tight">{onlineHosts}</h3>
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">Available Hosts</p>
                    </div>
                </Card>

                <Card className="p-5 flex flex-col justify-between group hover:border-[rgba(244,63,94,0.3)] transition-all">
                    <div className="flex justify-between items-start">
                        <div className="p-2.5 rounded-lg bg-[rgba(244,63,94,0.1)] text-rose-400 group-hover:bg-[rgba(244,63,94,0.2)] transition-colors border border-[rgba(244,63,94,0.1)]">
                            <Server className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-mono text-rose-400 uppercase tracking-widest bg-[rgba(244,63,94,0.05)] px-2 py-0.5 rounded-full border border-[rgba(244,63,94,0.1)]">OFFLINE</span>
                    </div>
                    <div className="mt-4">
                        <h3 className="text-3xl font-bold text-white tracking-tight">{offlineHosts}</h3>
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">Unreachable</p>
                    </div>
                </Card>

                <Card className="p-5 flex flex-col justify-between group hover:border-amber-500/30 transition-all">
                    <div className="flex justify-between items-start">
                        <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500/20 transition-colors border border-amber-500/10">
                            <AlertTriangle className="w-5 h-5" />
                        </div>
                        <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest bg-amber-500/5 px-2 py-0.5 rounded-full border border-amber-500/10">ACTIVE</span>
                    </div>
                    <div className="mt-4">
                        <h3 className="text-3xl font-bold text-white tracking-tight">{filteredProblems.length}</h3>
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">Critical Events</p>
                    </div>
                </Card>

                <Card className="p-5 flex flex-col justify-between group hover:border-[rgba(79,70,229,0.3)] transition-all">
                    <div className="flex justify-between items-start">
                        <div className="p-2.5 rounded-lg bg-[rgba(79,70,229,0.1)] text-indigo-400 group-hover:bg-[rgba(79,70,229,0.2)] transition-colors border border-[rgba(79,70,229,0.1)]">
                            <ExternalLink className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="mt-4">
                        <a href={zabbixUrl} target="_blank" className="text-sm font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1 group/link">
                            Open Console <ExternalLink className="w-3 h-3 group-hover/link:translate-x-0.5 transition-transform" />
                        </a>
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">Advanced Mgmt</p>
                    </div>
                </Card>
            </div>

            {/* TAB CONTENT: ALERTS */}
            {activeTab === 'problems' && (
                <Card className="overflow-hidden flex flex-col h-150 animate-in slide-in-from-bottom-2 fade-in duration-300 shadow-2xl">
                    <div className="p-4 border-b border-[rgba(255,255,255,0.05)] flex items-center justify-between bg-white/[0.02]">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2 uppercase tracking-wider">
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                            Problem Stream
                        </h2>
                        <div className="flex items-center gap-3">
                            <div className="relative w-[180px]">
                                <Select value={severityFilter} onValueChange={setSeverityFilter}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="All Severities" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Severities</SelectItem>
                                        <SelectItem value="5">Disaster</SelectItem>
                                        <SelectItem value="4">High</SelectItem>
                                        <SelectItem value="3">Average</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>
                    <div className="flex-1 overflow-auto custom-scrollbar">
                        {filteredProblems.length > 0 ? (
                            <table className="w-full">
                                <thead className="sticky top-0 bg-surface/90 backdrop-blur-md z-10 border-b border-[rgba(255,255,255,0.05)]">
                                    <tr>
                                        <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-30 tracking-wider">Severity</th>
                                        <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 tracking-wider">Description</th>
                                        <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-50 tracking-wider">Host</th>
                                        <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-37.5 tracking-wider">Time</th>
                                        <th className="text-right text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-30 tracking-wider">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[rgba(255,255,255,0.05)]">
                                    {filteredProblems.map((problem) => (
                                        <tr key={problem.eventid} className="hover:bg-white/[0.03] transition-colors group">
                                            <td className="py-3 px-4">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[9px] font-bold uppercase tracking-wider shadow-sm ${severityColors[problem.severity]}`}>
                                                    {severityLabels[problem.severity]}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className="text-sm text-foreground font-medium block">{problem.name}</span>
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-2 text-xs">
                                                    <Server className="w-3.5 h-3.5 text-muted-foreground" />
                                                    <span className="text-indigo-300">{problem.hosts?.[0]?.name}</span>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-xs text-muted-foreground font-mono">
                                                {new Date(parseInt(problem.clock) * 1000).toLocaleTimeString()}
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                <Button
                                                    onClick={() => setAckEventId(problem.eventid)}
                                                    variant="ghost"
                                                    size="sm"
                                                    className="opacity-0 group-hover:opacity-100 focus:opacity-100"
                                                    isLoading={isAckSubmitting && ackEventId === problem.eventid}
                                                >
                                                    ACKNOWLEDGE
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <div className="h-full flex items-center justify-center">
                                <EmptyState type="no-alerts" title="All Clear" subtitle="No active problems match your filter." />
                            </div>
                        )}
                    </div>
                </Card>
            )}

            {/* TAB CONTENT: HOSTS (Console) */}
            {activeTab === 'hosts' && (
                <Card className="overflow-hidden flex flex-col h-150 animate-in slide-in-from-bottom-2 fade-in duration-300 shadow-2xl">
                    <div className="p-4 border-b border-[rgba(255,255,255,0.05)] flex items-center justify-between bg-white/[0.02]">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2 uppercase tracking-wider">
                            <Server className="w-4 h-4 text-indigo-400" />
                            Managed Assets
                        </h2>
                        <div className="relative w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground z-10" />
                            <Input
                                type="text"
                                placeholder="Search hosts..."
                                value={hostSearch}
                                onChange={(e) => setHostSearch(e.target.value)}
                                className="pl-9 h-8"
                            />
                        </div>
                    </div>
                    <div className="flex-1 overflow-auto custom-scrollbar">
                        <table className="w-full">
                            <thead className="sticky top-0 bg-surface/90 backdrop-blur-md z-10 border-b border-[rgba(255,255,255,0.05)]">
                                <tr>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-15 tracking-wider">Status</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 tracking-wider">Hostname</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 tracking-wider">IP / DNS</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 tracking-wider">Avail</th>
                                    <th className="text-right text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 tracking-wider">Control</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[rgba(255,255,255,0.05)]">
                                {filteredHosts.map((host) => (
                                    <tr key={host.hostid} className="hover:bg-white/[0.03] transition-colors">
                                        <td className="py-3 px-4">
                                            {host.available === '1' ? (
                                                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] ring-2 ring-[rgba(16,185,129,0.2)]" />
                                            ) : host.available === '2' ? (
                                                <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)] ring-2 ring-[rgba(244,63,94,0.2)]" />
                                            ) : (
                                                <div className="w-2.5 h-2.5 rounded-full bg-gray-600 ring-2 ring-[rgba(107,114,128,0.2)]" />
                                            )}
                                        </td>
                                        <td className="py-3 px-4 font-medium text-foreground">{host.name}</td>
                                        <td className="py-3 px-4 text-xs text-muted-foreground font-mono">{host.host}</td>
                                        <td className="py-3 px-4">
                                            {host.available === '1' ? <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 bg-[rgba(16,185,129,0.1)] px-2 py-0.5 rounded-sm border border-[rgba(16,185,129,0.2)]">Available</span> :
                                                host.available === '2' ? <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400 bg-[rgba(244,63,94,0.1)] px-2 py-0.5 rounded-sm border border-[rgba(244,63,94,0.2)]">Down</span> :
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-[rgba(255,255,255,0.05)] px-2 py-0.5 rounded-sm border border-[rgba(255,255,255,0.1)]">Unknown</span>}
                                        </td>
                                        <td className="py-3 px-4 text-right">
                                            <Button
                                                onClick={() => toggleHostStatus(host)}
                                                disabled={processingHostId === host.hostid}
                                                variant={host.status === '0' ? 'secondary' : 'ghost'}
                                                size="sm"
                                                isLoading={processingHostId === host.hostid}
                                            >
                                                {!processingHostId && <Power className="w-3 h-3 mr-1.5" />}
                                                {host.status === '0' ? 'Enabled' : 'Disabled'}
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* TAB CONTENT: HISTORY - NEW */}
            {activeTab === 'history' && (
                <Card className="overflow-hidden flex flex-col h-150 animate-in slide-in-from-bottom-2 fade-in duration-300 shadow-2xl">
                    <div className="p-4 border-b border-[rgba(255,255,255,0.05)] flex items-center justify-between bg-white/[0.02]">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2 uppercase tracking-wider">
                            <HistoryIcon className="w-4 h-4 text-indigo-400" />
                            Incident History
                        </h2>
                    </div>
                    <div className="flex-1 overflow-auto custom-scrollbar">
                        <table className="w-full">
                            <thead className="sticky top-0 bg-surface/90 backdrop-blur-md z-10 border-b border-[rgba(255,255,255,0.05)]">
                                <tr>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-30 tracking-wider">Severity</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 tracking-wider">Title</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-50 tracking-wider">Host</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-37.5 tracking-wider">Time</th>
                                    <th className="text-left text-[10px] font-bold text-muted-foreground uppercase py-3 px-4 w-30 tracking-wider">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[rgba(255,255,255,0.05)]">
                                {historyAlerts.length > 0 ? (
                                    historyAlerts.map((alert) => (
                                        <tr key={alert.id} className="hover:bg-white/[0.03] transition-colors">
                                            <td className="py-3 px-4">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[9px] font-bold uppercase tracking-wider
                                                    ${alert.severity === 'Critical' || alert.severity === 'Disaster' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                                                        alert.severity === 'High' ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' :
                                                            alert.severity === 'Warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                                                                'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                                    }
                                                `}>
                                                    {alert.severity}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 align-top">
                                                <span className="text-sm text-foreground font-medium block">{alert.title}</span>
                                                {alert.description && <span className="text-xs text-muted-foreground truncate max-w-md block opacity-[0.7] mt-0.5">{alert.description}</span>}
                                                {alert.ai_insight && (
                                                    <div className="mt-2 p-2.5 rounded bg-[rgba(79,70,229,0.1)] border border-[rgba(79,70,229,0.2)] text-xs text-indigo-200">
                                                        <div className="flex items-center gap-1.5 font-bold text-indigo-400 mb-1">
                                                            <Sparkles className="w-3 h-3" />
                                                            AI RCA Insight
                                                        </div>
                                                        <p className="leading-relaxed whitespace-pre-wrap">{alert.ai_insight}</p>
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-2 text-xs">
                                                    <Server className="w-3.5 h-3.5 text-muted-foreground" />
                                                    <span className="text-indigo-300">{alert.host}</span>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-xs text-muted-foreground font-mono">
                                                {new Date(alert.triggered_at).toLocaleString()}
                                            </td>
                                            <td className="py-3 px-4">
                                                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm border ${alert.status === 'resolved' ? 'text-emerald-400 bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.2)]' : 'text-rose-400 bg-[rgba(244,63,94,0.1)] border-[rgba(244,63,94,0.2)]'}`}>
                                                    {alert.status.toUpperCase()}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
                                            No history records found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* Acknowledge Modal */}
            <Modal
                open={!!ackEventId}
                onOpenChange={(open) => !open && setAckEventId(null)}
                title="Acknowledge Problem"
                subtitle="Confirm that you are investigating this issue."
                size="md"
            >
                <form onSubmit={handleAcknowledge} className="space-y-4">
                    <div>
                        <label className="block text-[10px] font-bold text-muted-foreground mb-2 uppercase tracking-wider">Audit Message</label>
                        <Textarea
                            value={ackMessage}
                            onChange={(e) => setAckMessage(e.target.value)}
                            className="min-h-[100px]"
                            placeholder="e.g. Investigating root cause..."
                            autoFocus
                            required
                        />
                    </div>
                    <div className="flex items-center justify-end gap-3 pt-2">
                        <Button type="button" variant="ghost" onClick={() => setAckEventId(null)}>Cancel</Button>
                        <Button type="submit" disabled={isAckSubmitting || !ackMessage.trim()} variant="default" isLoading={isAckSubmitting} className="shadow-lg shadow-[rgba(6,182,212,0.2)]">
                            Confirm
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Legacy/Detailed View */}
            <div className={`mt-8 ${isFullscreen ? 'fixed inset-0 z-40 bg-black' : ''}`}>
                <div className="flex items-center justify-between p-2">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">Zabbix Dashboard View</p>
                    <Button onClick={() => setIsFullscreen(!isFullscreen)} variant="ghost" size="sm">
                        {isFullscreen ? 'Exit Fullscreen' : 'Maximize'}
                    </Button>
                </div>
                <div className={`${isFullscreen ? 'h-screen' : 'h-[0px] overflow-hidden'} transition-all bg-black border border-[rgba(255,255,255,0.1)] rounded-xl`}>
                    <iframe
                        src={`${zabbixUrl}/zabbix.php?action=dashboard.view&kiosk=1`}
                        className="w-full h-full"
                        title="Zabbix Dashboard"
                        sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                    />
                </div>
            </div>
        </PageContainer>
    );
}
