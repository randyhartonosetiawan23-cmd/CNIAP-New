// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Distinguish source failures from a confirmed empty alert result.
// REASON  : Per-source catch handlers converted outages to empty arrays and rendered a false All Clear state.
// IMPACT  : Alerts loading/error/empty-state semantics; source endpoint contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Alerts Center
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Unified alert management combining:
 * - Zabbix problems (infrastructure)
 * - Monitoring alerts (persisted by backend consumer)
 * - RADIUS session anomalies
 * - Traffic anomalies
 *
 * Deduplication: Zabbix problems that have a matching monitoring alert
 * (by external_id = eventid) are shown only from the monitoring source,
 * since monitoring alerts have richer status (ack, resolved, AI insight).
 *
 * @module pages/alerts
 * @author CNIAP Team
 */

import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { apiFetch } from '@/lib/api-client';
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
 XCircle,
 Sparkles
} from '@/lib/icons';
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
 external_id?: string;
 title: string;
 severity: string;
 status: string;
 host: string;
 triggered_at: string;
 resolved_at?: string;
 description?: string;
 ai_insight?: string;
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
 ai_insight?: string;
};

// =============================================================================
// HELPERS
// =============================================================================

const severityConfig: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
 critical: { label: 'Critical', color: 'bg-destructive/10 text-destructive border-destructive/20', icon: <XCircle className="w-4 h-4" /> },
 high: { label: 'High', color: 'bg-orange-500/10 text-orange-500 border-orange-500/20', icon: <AlertTriangle className="w-4 h-4" /> },
 warning: { label: 'Warning', color: 'bg-warning/10 text-warning border-warning/20', icon: <AlertTriangle className="w-4 h-4" /> },
 info: { label: 'Info', color: 'bg-info/10 text-info border-info/20', icon: <Bell className="w-4 h-4" /> },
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
 const [dataError, setDataError] = useState<string | null>(null);
 const [dataUnavailable, setDataUnavailable] = useState(false);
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
 const [zabbixResult, monitoringResult] = await Promise.allSettled([
 apiFetch<ZabbixProblem[]>('/zabbix/problems'),
 apiFetch<MonitoringAlert[]>('/monitoring/alerts?limit=100'),
 ]);
 const failedSources = [
 zabbixResult.status === 'rejected' ? 'Zabbix' : null,
 monitoringResult.status === 'rejected' ? 'Monitoring' : null,
 ].filter((source): source is string => source !== null);

 if (failedSources.length === 2) {
 setDataError('Unable to load alert sources. Existing alert data may be stale.');
 setDataUnavailable(true);
 if (!silent) showError('Failed to fetch alerts');
 return;
 }

 setDataUnavailable(false);
 setDataError(
 failedSources.length > 0
 ? `Unable to load ${failedSources.join(' and ')} alerts. Results are incomplete.`
 : null,
 );
 const zabbixProblems = zabbixResult.status === 'fulfilled' ? zabbixResult.value : [];
 const monitoringAlerts = monitoringResult.status === 'fulfilled' ? monitoringResult.value : [];

 // Build a Set of Zabbix event IDs already present in monitoring alerts.
 // monitoring_alerts.external_id stores the Zabbix event_id.
 // These monitoring alerts have richer status (ack, resolved, AI insight),
 // so we prefer them over raw Zabbix problems.
 const monitoringExternalIds = new Set<string>();
 (monitoringAlerts || []).forEach((a) => {
 if (a.external_id) {
 monitoringExternalIds.add(a.external_id);
 }
 });

 // Unify alerts from all sources
 const unified: UnifiedAlert[] = [];

 // Zabbix problems — skip those already in monitoring alerts
 (zabbixProblems || []).forEach((p) => {
 if (monitoringExternalIds.has(p.eventid)) {
 // This problem is already persisted as a monitoring alert; skip
 return;
 }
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

 // Monitoring alerts (includes persisted Zabbix alerts + custom internal alerts)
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
 ai_insight: a.ai_insight,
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
 setDataError('Unable to load alert sources. Existing alert data may be stale.');
 setDataUnavailable(true);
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
 const initialTimer = setTimeout(() => {
 void fetchData();
 }, 0);
 return () => clearTimeout(initialTimer);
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
 <PageContainer>
 <PageHeader
 title="Alerts Center"
 subtitle="Unified view of infrastructure, RADIUS, and traffic alerts from all sources."
 icon={Bell}
 breadcrumbs={[{ label: 'Alerts' }]}
 actions={
 <div className="flex items-center gap-2">
 <Button
 variant={autoRefresh ? 'default' : 'outline'}
 size="sm"
 onClick={() => setAutoRefresh(!autoRefresh)}
 >
 {autoRefresh ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
 {autoRefresh ? 'Auto-refresh ON' : 'Auto-refresh OFF'}
 </Button>
 <Button
 variant="outline"
 size="sm"
 onClick={() => fetchData()}
 disabled={isRefreshing}
 >
 <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
 Refresh
 </Button>
 </div>
 }
 />

 {dataError && (
 <div role="alert" className="border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
 {dataError}
 </div>
 )}

 {/* Stats Cards */}
 <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
 <Card className="p-4 text-center bg-surface/40 backdrop-blur-md border border-[rgba(255,255,255,0.1)]">
 <div className="text-2xl font-bold text-foreground">{loading || dataUnavailable ? 'N/A' : stats.total}</div>
 <div className="text-xs text-muted-foreground">Total Alerts</div>
 </Card>
 <Card className="p-4 text-center bg-surface/40 backdrop-blur-md border border-destructive/30">
 <div className="text-2xl font-bold text-destructive">{loading || dataUnavailable ? 'N/A' : stats.critical}</div>
 <div className="text-xs text-muted-foreground">Critical</div>
 </Card>
 <Card className="p-4 text-center bg-surface/40 backdrop-blur-md border border-orange-500/30">
 <div className="text-2xl font-bold text-orange-500">{loading || dataUnavailable ? 'N/A' : stats.high}</div>
 <div className="text-xs text-muted-foreground">High</div>
 </Card>
 <Card className="p-4 text-center bg-surface/40 backdrop-blur-md border border-warning/30">
 <div className="text-2xl font-bold text-warning">{loading || dataUnavailable ? 'N/A' : stats.warning}</div>
 <div className="text-xs text-muted-foreground">Warning</div>
 </Card>
 <Card className="p-4 text-center bg-surface/40 backdrop-blur-md border border-info/30">
 <div className="text-2xl font-bold text-info">{loading || dataUnavailable ? 'N/A' : stats.acknowledged}</div>
 <div className="text-xs text-muted-foreground">Acknowledged</div>
 </Card>
 <Card className="p-4 text-center bg-surface/40 backdrop-blur-md border border-success/30">
 <div className="text-2xl font-bold text-success">{loading || dataUnavailable ? 'N/A' : stats.resolved_today}</div>
 <div className="text-xs text-muted-foreground">Resolved</div>
 </Card>
 </div>

 {/* Filters */}
 <Card className="p-4 bg-surface/40 backdrop-blur-md border border-[rgba(255,255,255,0.1)]">
 <div className="flex flex-wrap items-center gap-4">
 <div className="flex items-center gap-2">
 <Filter className="w-4 h-4 text-foreground-muted" />
 <span className="text-sm font-medium text-foreground">Filters:</span>
 </div>

 <div className="flex flex-wrap items-center gap-4">
 {/* Search */}
 <div className="relative flex-1 min-w-[200px]">
 <Input
 placeholder="Search alerts..."
 value={searchQuery}
 onChange={(e) => setSearchQuery(e.target.value)}
 className="bg-surface-highlight pl-9"
 />
 <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
 </div>

 {/* Severity Filter */}
 <Select value={severityFilter} onValueChange={setSeverityFilter}>
 <SelectTrigger className="w-[140px] bg-surface-highlight">
 <SelectValue placeholder="Severity" />
 </SelectTrigger>
 <SelectContent>
 <SelectItem value="all">All Severities</SelectItem>
 <SelectItem value="critical">Critical</SelectItem>
 <SelectItem value="high">High</SelectItem>
 <SelectItem value="warning">Warning</SelectItem>
 <SelectItem value="info">Info</SelectItem>
 </SelectContent>
 </Select>

 {/* Source Filter */}
 <Select value={sourceFilter} onValueChange={setSourceFilter}>
 <SelectTrigger className="w-[140px] bg-surface-highlight">
 <SelectValue placeholder="Source" />
 </SelectTrigger>
 <SelectContent>
 <SelectItem value="all">All Sources</SelectItem>
 <SelectItem value="zabbix">Zabbix</SelectItem>
 <SelectItem value="monitoring">Monitoring</SelectItem>
 <SelectItem value="radius">RADIUS</SelectItem>
 <SelectItem value="traffic">Traffic</SelectItem>
 </SelectContent>
 </Select>

 {/* Status Filter */}
 <Select value={statusFilter} onValueChange={setStatusFilter}>
 <SelectTrigger className="w-[140px] bg-surface-highlight">
 <SelectValue placeholder="Status" />
 </SelectTrigger>
 <SelectContent>
 <SelectItem value="all">All Status</SelectItem>
 <SelectItem value="active">Active</SelectItem>
 <SelectItem value="acknowledged">Acknowledged</SelectItem>
 <SelectItem value="resolved">Resolved</SelectItem>
 </SelectContent>
 </Select>
 </div>
 </div>
 </Card>

 {/* Alerts List */}
 <Card className="overflow-hidden bg-surface/40 backdrop-blur-md border border-[rgba(255,255,255,0.1)]">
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
 ) : dataError && filteredAlerts.length === 0 ? (
 <div className="p-8 text-center">
 <AlertTriangle className="mx-auto h-8 w-8 text-warning" />
 <p className="mt-2 text-sm font-medium text-foreground">Alert data unavailable</p>
 <p className="mt-1 text-xs text-foreground-muted">Retry to confirm the current operational state.</p>
 </div>
 ) : filteredAlerts.length === 0 ? (
 <div className="p-8">
 <EmptyState
 type="no-alerts"
 title="All Clear"
 subtitle="No alerts match your current filters."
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
 {alert.ai_insight && (
 <div className="mt-2 p-3 rounded-lg bg-[rgba(79,70,229,0.1)] border border-[rgba(79,70,229,0.2)] text-sm text-indigo-200">
 <div className="flex items-center gap-1.5 font-semibold text-indigo-400 mb-1">
 <Sparkles className="w-3.5 h-3.5" />
 AI RCA Insight
 </div>
 <p className="leading-relaxed whitespace-pre-wrap">{alert.ai_insight}</p>
 </div>
 )}
 </div>

 {/* Actions */}
 {alert.status === 'active' && alert.source === 'zabbix' && (
 <Button
 variant="outline"
 size="sm"
 onClick={() => handleAcknowledge(alert)}
 >
 <CheckCircle2 className="w-4 h-4" />
 Acknowledge
 </Button>
 )}
 </div>
 </motion.div>
 );
 })}
 </AnimatePresence>
 </div>
 )}
 </Card>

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
 </PageContainer>
 );
}
