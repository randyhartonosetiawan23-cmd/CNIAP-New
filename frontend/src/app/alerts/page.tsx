'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Alerts Center
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Unified alert management combining:
 * - Zabbix problems (infrastructure)
 * - RADIUS session anomalies
 * - Traffic anomalies
 * - Custom monitoring alerts
 * 
 * @module pages/alerts
 * @author CNIAP Team
 */

import { GlassCard } from '@/components/ui/GlassCard';
import { GlassButton } from '@/components/ui/GlassButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/context/ToastContext';
import { apiFetch } from '@/utils/api';
import {
    AlertTriangle,
    Bell,
    BellOff,
    CheckCircle2,
    Clock,
    Filter,
    RefreshCw,
    Search,
    Server,
    Shield,
    Wifi,
    XCircle
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

// =============================================================================
// TYPES
// =============================================================================

interface ZabbixProblem {
    eventid: string;
    objectid: string;
    name: string;
    severity: string;
    clock: string;
    acknowledged: string;
    hosts: { hostid: string; host: string; name: string }[];
}

interface MonitoringAlert {
    id: number;
    title: string;
    severity: string;
    status: string;
    host: string;
    triggered_at: string;
    resolved_at?: string;
    description?: string;
}

interface AlertStats {
    total: number;
    critical: number;
    high: number;
    warning: number;
    acknowledged: number;
    resolved_today: number;
}

type UnifiedAlert = {
    id: string;
    source: 'zabbix' | 'monitoring' | 'radius' | 'traffic';
    title: string;
    severity: 'critical' | 'high' | 'warning' | 'info';
    status: 'active' | 'acknowledged' | 'resolved';
    host: string;
    timestamp: string;
    description?: string;
};

// =============================================================================
// HELPERS
// =============================================================================

const severityConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
    critical: { label: 'Critical', color: 'bg-red-500/20 text-red-400 border-red-500/30', icon: <XCircle className="w-4 h-4" /> },
    high: { label: 'High', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30', icon: <AlertTriangle className="w-4 h-4" /> },
    warning: { label: 'Warning', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30', icon: <AlertTriangle className="w-4 h-4" /> },
    info: { label: 'Info', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30', icon: <Bell className="w-4 h-4" /> },
};

const mapZabbixSeverity = (severity: string): 'critical' | 'high' | 'warning' | 'info' => {
    const num = parseInt(severity, 10);
    if (num >= 5) return 'critical';
    if (num >= 4) return 'high';
    if (num >= 2) return 'warning';
    return 'info';
};

const mapMonitoringSeverity = (severity: string): 'critical' | 'high' | 'warning' | 'info' => {
    const lower = severity.toLowerCase();
    if (lower === 'critical' || lower === 'disaster') return 'critical';
    if (lower === 'high' || lower === 'major') return 'high';
    if (lower === 'warning' || lower === 'average') return 'warning';
    return 'info';
};

const formatTimestamp = (ts: string): string => {
    try {
        // Handle Unix timestamp (Zabbix)
        if (/^\d{10}$/.test(ts)) {
            return new Date(parseInt(ts, 10) * 1000).toLocaleString();
        }
        return new Date(ts).toLocaleString();
    } catch {
        return ts;
    }
};

// =============================================================================
// ALERTS PAGE
// =============================================================================

export default function AlertsPage() {
    const [alerts, setAlerts] = useState<UnifiedAlert[]>([]);
    const [stats, setStats] = useState<AlertStats>({
        total: 0,
        critical: 0,
        high: 0,
        warning: 0,
        acknowledged: 0,
        resolved_today: 0,
    });
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const { showError, showSuccess } = useToast();

    // Filters
    const [severityFilter, setSeverityFilter] = useState<string>('all');
    const [sourceFilter, setSourceFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('active');
    const [searchQuery, setSearchQuery] = useState('');

    // Auto-refresh
    const [autoRefresh, setAutoRefresh] = useState(true);

    const fetchData = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        setIsRefreshing(true);

        try {
            const [zabbixProblems, monitoringAlerts] = await Promise.all([
                apiFetch<ZabbixProblem[]>('/zabbix/problems').catch(() => []),
                apiFetch<MonitoringAlert[]>('/monitoring/alerts?limit=100').catch(() => []),
            ]);

            // Unify alerts from all sources
            const unified: UnifiedAlert[] = [];

            // Zabbix problems
            (zabbixProblems || []).forEach((p) => {
                unified.push({
                    id: `zabbix-${p.eventid}`,
                    source: 'zabbix',
                    title: p.name,
                    severity: mapZabbixSeverity(p.severity),
                    status: p.acknowledged === '1' ? 'acknowledged' : 'active',
                    host: p.hosts?.[0]?.name || p.hosts?.[0]?.host || 'Unknown',
                    timestamp: p.clock,
                    description: `Zabbix Event ID: ${p.eventid}`,
                });
            });

            // Monitoring alerts
            (monitoringAlerts || []).forEach((a) => {
                unified.push({
                    id: `monitoring-${a.id}`,
                    source: 'monitoring',
                    title: a.title,
                    severity: mapMonitoringSeverity(a.severity),
                    status: a.status === 'resolved' ? 'resolved' : a.status === 'acknowledged' ? 'acknowledged' : 'active',
                    host: a.host || 'System',
                    timestamp: a.triggered_at,
                    description: a.description,
                });
            });

            // Sort by timestamp (newest first)
            unified.sort((a, b) => {
                const timeA = /^\d{10}$/.test(a.timestamp) ? parseInt(a.timestamp, 10) * 1000 : new Date(a.timestamp).getTime();
                const timeB = /^\d{10}$/.test(b.timestamp) ? parseInt(b.timestamp, 10) * 1000 : new Date(b.timestamp).getTime();
                return timeB - timeA;
            });

            setAlerts(unified);

            // Calculate stats
            const newStats: AlertStats = {
                total: unified.length,
                critical: unified.filter((a) => a.severity === 'critical' && a.status === 'active').length,
                high: unified.filter((a) => a.severity === 'high' && a.status === 'active').length,
                warning: unified.filter((a) => a.severity === 'warning' && a.status === 'active').length,
                acknowledged: unified.filter((a) => a.status === 'acknowledged').length,
                resolved_today: unified.filter((a) => a.status === 'resolved').length,
            };
            setStats(newStats);
        } catch (err) {
            if (!silent) {
                showError('Failed to fetch alerts');
            }
            console.error('Failed to fetch alerts:', err);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    // Initial fetch
    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Auto-refresh every 30s
    useEffect(() => {
        if (!autoRefresh) return;
        const interval = setInterval(() => fetchData(true), 30000);
        return () => clearInterval(interval);
    }, [autoRefresh, fetchData]);

    // Acknowledge alert
    const handleAcknowledge = async (alert: UnifiedAlert) => {
        if (alert.source !== 'zabbix') {
            showError('Only Zabbix alerts can be acknowledged from this interface');
            return;
        }

        const eventId = alert.id.replace('zabbix-', '');
        try {
            await apiFetch('/zabbix/acknowledge', {
                method: 'POST',
                body: JSON.stringify({
                    eventids: [eventId],
                    message: 'Acknowledged from CNIAP Alerts Center',
                    action: 6, // Close + Acknowledge
                }),
            });
            showSuccess('Alert acknowledged');
            fetchData(true);
        } catch {
            showError('Failed to acknowledge alert');
        }
    };

    // Filter alerts
    const filteredAlerts = alerts.filter((alert) => {
        if (severityFilter !== 'all' && alert.severity !== severityFilter) return false;
        if (sourceFilter !== 'all' && alert.source !== sourceFilter) return false;
        if (statusFilter !== 'all' && alert.status !== statusFilter) return false;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            return (
                alert.title.toLowerCase().includes(q) ||
                alert.host.toLowerCase().includes(q) ||
                alert.description?.toLowerCase().includes(q)
            );
        }
        return true;
    });

    // ==========================================================================
    // RENDER
    // ==========================================================================

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        <Bell className="w-6 h-6 text-primary" />
                        Alerts Center
                    </h1>
                    <p className="text-sm text-foreground-muted mt-1">
                        Unified view of all system alerts and notifications
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <GlassButton
                        variant={autoRefresh ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => setAutoRefresh(!autoRefresh)}
                    >
                        {autoRefresh ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                        {autoRefresh ? 'Auto-refresh ON' : 'Auto-refresh OFF'}
                    </GlassButton>
                    <GlassButton
                        variant="outline"
                        size="sm"
                        onClick={() => fetchData()}
                        disabled={isRefreshing}
                    >
                        <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        Refresh
                    </GlassButton>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <GlassCard variant="glass" className="p-4 text-center">
                    <div className="text-2xl font-bold text-foreground">{stats.total}</div>
                    <div className="text-xs text-foreground-muted">Total Alerts</div>
                </GlassCard>
                <GlassCard variant="glass" className="p-4 text-center border-red-500/30">
                    <div className="text-2xl font-bold text-red-400">{stats.critical}</div>
                    <div className="text-xs text-foreground-muted">Critical</div>
                </GlassCard>
                <GlassCard variant="glass" className="p-4 text-center border-orange-500/30">
                    <div className="text-2xl font-bold text-orange-400">{stats.high}</div>
                    <div className="text-xs text-foreground-muted">High</div>
                </GlassCard>
                <GlassCard variant="glass" className="p-4 text-center border-yellow-500/30">
                    <div className="text-2xl font-bold text-yellow-400">{stats.warning}</div>
                    <div className="text-xs text-foreground-muted">Warning</div>
                </GlassCard>
                <GlassCard variant="glass" className="p-4 text-center border-blue-500/30">
                    <div className="text-2xl font-bold text-blue-400">{stats.acknowledged}</div>
                    <div className="text-xs text-foreground-muted">Acknowledged</div>
                </GlassCard>
                <GlassCard variant="glass" className="p-4 text-center border-green-500/30">
                    <div className="text-2xl font-bold text-green-400">{stats.resolved_today}</div>
                    <div className="text-xs text-foreground-muted">Resolved</div>
                </GlassCard>
            </div>

            {/* Filters */}
            <GlassCard variant="glass" className="p-4">
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-foreground-muted" />
                        <span className="text-sm font-medium text-foreground">Filters:</span>
                    </div>

                    {/* Search */}
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted" />
                        <input
                            type="text"
                            placeholder="Search alerts..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-surface-highlight border border-border rounded-lg text-sm text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary/50"
                        />
                    </div>

                    {/* Severity Filter */}
                    <select
                        value={severityFilter}
                        onChange={(e) => setSeverityFilter(e.target.value)}
                        className="px-3 py-2 bg-surface-highlight border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    >
                        <option value="all">All Severities</option>
                        <option value="critical">Critical</option>
                        <option value="high">High</option>
                        <option value="warning">Warning</option>
                        <option value="info">Info</option>
                    </select>

                    {/* Source Filter */}
                    <select
                        value={sourceFilter}
                        onChange={(e) => setSourceFilter(e.target.value)}
                        className="px-3 py-2 bg-surface-highlight border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    >
                        <option value="all">All Sources</option>
                        <option value="zabbix">Zabbix</option>
                        <option value="monitoring">Monitoring</option>
                        <option value="radius">RADIUS</option>
                        <option value="traffic">Traffic</option>
                    </select>

                    {/* Status Filter */}
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3 py-2 bg-surface-highlight border border-border rounded-lg text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                    >
                        <option value="all">All Status</option>
                        <option value="active">Active</option>
                        <option value="acknowledged">Acknowledged</option>
                        <option value="resolved">Resolved</option>
                    </select>
                </div>
            </GlassCard>

            {/* Alerts List */}
            <GlassCard variant="glass" className="overflow-hidden">
                <div className="p-4 border-b border-border">
                    <h2 className="text-lg font-semibold text-foreground">
                        Active Alerts ({filteredAlerts.length})
                    </h2>
                </div>

                {loading ? (
                    <div className="p-8 text-center">
                        <RefreshCw className="w-8 h-8 animate-spin text-primary mx-auto" />
                        <p className="text-sm text-foreground-muted mt-2">Loading alerts...</p>
                    </div>
                ) : filteredAlerts.length === 0 ? (
                    <div className="p-8">
                        <EmptyState
                            type="no-alerts"
                            title="All Clear"
                            description="No alerts match your current filters."
                        />
                    </div>
                ) : (
                    <div className="divide-y divide-border">
                        <AnimatePresence>
                            {filteredAlerts.map((alert) => {
                                const config = severityConfig[alert.severity] || severityConfig.info;
                                return (
                                    <motion.div
                                        key={alert.id}
                                        initial={{ opacity: 0, y: -10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: 10 }}
                                        className="p-4 hover:bg-surface-highlight/50 transition-colors"
                                    >
                                        <div className="flex items-start gap-4">
                                            {/* Severity Icon */}
                                            <div className={`p-2 rounded-lg ${config.color}`}>
                                                {config.icon}
                                            </div>

                                            {/* Content */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h3 className="font-medium text-foreground truncate">
                                                        {alert.title}
                                                    </h3>
                                                    <Badge variant="outline" className={config.color}>
                                                        {config.label}
                                                    </Badge>
                                                    <Badge variant="outline" className="text-foreground-muted">
                                                        {alert.source}
                                                    </Badge>
                                                    {alert.status === 'acknowledged' && (
                                                        <Badge variant="outline" className="bg-blue-500/20 text-blue-400">
                                                            <CheckCircle2 className="w-3 h-3 mr-1" />
                                                            Acknowledged
                                                        </Badge>
                                                    )}
                                                    {alert.status === 'resolved' && (
                                                        <Badge variant="outline" className="bg-green-500/20 text-green-400">
                                                            <CheckCircle2 className="w-3 h-3 mr-1" />
                                                            Resolved
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-4 mt-1 text-sm text-foreground-muted">
                                                    <span className="flex items-center gap-1">
                                                        <Server className="w-3 h-3" />
                                                        {alert.host}
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        {formatTimestamp(alert.timestamp)}
                                                    </span>
                                                </div>
                                                {alert.description && (
                                                    <p className="text-sm text-foreground-muted mt-1 line-clamp-2">
                                                        {alert.description}
                                                    </p>
                                                )}
                                            </div>

                                            {/* Actions */}
                                            {alert.status === 'active' && alert.source === 'zabbix' && (
                                                <GlassButton
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleAcknowledge(alert)}
                                                >
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    Acknowledge
                                                </GlassButton>
                                            )}
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                )}
            </GlassCard>

            {/* Source Legend */}
            <div className="flex items-center justify-center gap-6 text-sm text-foreground-muted">
                <span className="flex items-center gap-1">
                    <Server className="w-4 h-4 text-blue-400" />
                    Zabbix (Infrastructure)
                </span>
                <span className="flex items-center gap-1">
                    <Shield className="w-4 h-4 text-purple-400" />
                    Monitoring (Custom)
                </span>
                <span className="flex items-center gap-1">
                    <Wifi className="w-4 h-4 text-green-400" />
                    RADIUS (Sessions)
                </span>
            </div>
        </div>
    );
}
