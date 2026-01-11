/* eslint-disable no-console */
'use client';

/**
 * [NOC] Unified Incident Summary Widget
 * 
 * Aggregates and prioritizes incidents from:
 * - Zabbix (infrastructure monitoring)
 * - RADIUS (authentication failures)
 * - NetFlow (traffic anomalies)
 * 
 * Key Features:
 * - Severity-based prioritization
 * - Actionable quick actions
 * - Deep links to source systems
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    AlertTriangle,
    AlertCircle,
    Info,
    ExternalLink,
    CheckCircle,
    Clock,
    Filter,
    Bell,
    Zap,
    Server,
    Wifi,
    ShieldAlert,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';

// Unified incident type from multiple sources
export interface UnifiedIncident {
    id: string;
    source: 'zabbix' | 'radius' | 'netflow' | 'custom';
    severity: 'disaster' | 'high' | 'average' | 'warning' | 'info';
    title: string;
    description: string;
    host?: string;
    hostIp?: string;
    timestamp: string;
    duration?: string;
    acknowledged: boolean;
    externalLink?: string;
    suggestedAction?: {
        label: string;
        type: 'link' | 'action';
        href?: string;
    };
    metadata?: Record<string, unknown>;
}

interface IncidentSummaryWidgetProps {
    maxIncidents?: number;
    className?: string;
    autoRefreshMs?: number;
    onAcknowledge?: (incidentId: string) => Promise<void>;
}

const SOURCE_ICONS = {
    zabbix: Server,
    radius: ShieldAlert,
    netflow: Wifi,
    custom: Bell,
};

const SEVERITY_CONFIG = {
    disaster: {
        color: 'text-rose-400',
        bg: 'bg-rose-500/10',
        border: 'border-rose-500/30',
        icon: AlertTriangle,
        label: 'DISASTER',
    },
    high: {
        color: 'text-orange-400',
        bg: 'bg-orange-500/10',
        border: 'border-orange-500/30',
        icon: AlertCircle,
        label: 'HIGH',
    },
    average: {
        color: 'text-amber-400',
        bg: 'bg-amber-500/10',
        border: 'border-amber-500/30',
        icon: AlertCircle,
        label: 'AVERAGE',
    },
    warning: {
        color: 'text-yellow-400',
        bg: 'bg-yellow-500/10',
        border: 'border-yellow-500/30',
        icon: Info,
        label: 'WARNING',
    },
    info: {
        color: 'text-blue-400',
        bg: 'bg-blue-500/10',
        border: 'border-blue-500/30',
        icon: Info,
        label: 'INFO',
    },
};

// Mock data generator - in production, this fetches from /api/v1/noc/incidents
function generateMockIncidents(): UnifiedIncident[] {
    return [
        {
            id: 'zabbix-evt-1001',
            source: 'zabbix',
            severity: 'high',
            title: 'High CPU Load on Core Switch',
            description: 'CPU utilization has exceeded 95% for more than 5 minutes on sw-core-01.',
            host: 'sw-core-01',
            hostIp: '10.0.0.1',
            timestamp: new Date(Date.now() - 180000).toISOString(),
            duration: '3 min',
            acknowledged: false,
            externalLink: 'http://zabbix.local/tr_events.php?eventid=1001',
            suggestedAction: {
                label: 'View in Zabbix',
                type: 'link',
                href: 'http://zabbix.local/tr_events.php?eventid=1001',
            },
        },
        {
            id: 'radius-auth-2001',
            source: 'radius',
            severity: 'average',
            title: 'Multiple Auth Failures from MAC',
            description: '15 failed authentication attempts from AA:BB:CC:DD:EE:FF in the last 5 minutes.',
            host: 'NAS-AP-Library',
            hostIp: '10.10.5.20',
            timestamp: new Date(Date.now() - 300000).toISOString(),
            acknowledged: false,
            suggestedAction: {
                label: 'Block MAC',
                type: 'action',
            },
        },
        {
            id: 'netflow-anom-3001',
            source: 'netflow',
            severity: 'warning',
            title: 'Traffic Spike Detected',
            description: 'Unusual outbound traffic (3.5x baseline) from subnet 10.20.0.0/24.',
            timestamp: new Date(Date.now() - 600000).toISOString(),
            acknowledged: true,
            externalLink: 'http://grafana.local/d/netflow?from=now-1h&to=now',
            suggestedAction: {
                label: 'View in Grafana',
                type: 'link',
                href: 'http://grafana.local/d/netflow?from=now-1h&to=now',
            },
        },
        {
            id: 'zabbix-evt-1002',
            source: 'zabbix',
            severity: 'disaster',
            title: 'Link Down: Core to Distribution',
            description: 'SNMP agent not reachable on sw-dist-02. Interface Gi0/1 is reported DOWN.',
            host: 'sw-dist-02',
            hostIp: '10.0.0.10',
            timestamp: new Date(Date.now() - 60000).toISOString(),
            duration: '1 min',
            acknowledged: false,
            externalLink: 'http://zabbix.local/tr_events.php?eventid=1002',
        },
        {
            id: 'radius-quota-2002',
            source: 'radius',
            severity: 'info',
            title: 'User Quota 90% Reached',
            description: 'User john.doe@campus.edu has used 90% of their monthly data quota.',
            timestamp: new Date(Date.now() - 1800000).toISOString(),
            acknowledged: false,
            suggestedAction: {
                label: 'Notify User',
                type: 'action',
            },
        },
    ];
}

export function IncidentSummaryWidget({
    maxIncidents = 10,
    className = '',
    autoRefreshMs = 30000,
    onAcknowledge,
}: IncidentSummaryWidgetProps) {
    const [incidents, setIncidents] = useState<UnifiedIncident[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<'all' | 'unacknowledged'>('unacknowledged');
    const [sourceFilter, setSourceFilter] = useState<string | null>(null);
    const [demoMode, setDemoMode] = useState(false);

    const fetchIncidents = useCallback(async () => {
        try {
            // Try to fetch from real API first
            const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
            const token = localStorage.getItem('access_token');

            const response = await fetch(`${API_URL}/api/v1/zabbix/problems?limit=${maxIncidents}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });

            if (response.ok) {
                const data = await response.json();
                // Transform Zabbix problems to unified format
                const transformed: UnifiedIncident[] = (data.data || data || []).map((p: Record<string, unknown>) => ({
                    id: `zabbix-${p.eventid}`,
                    source: 'zabbix' as const,
                    severity: mapZabbixSeverity(p.severity as string),
                    title: p.name as string,
                    description: `Event ID: ${p.eventid}`,
                    host: (p.hosts as Array<{ name: string }>)?.[0]?.name,
                    timestamp: new Date(Number(p.clock) * 1000).toISOString(),
                    acknowledged: p.acknowledged === '1',
                    externalLink: `/monitoring?eventid=${p.eventid}`,
                }));
                setIncidents(transformed.slice(0, maxIncidents));
                setDemoMode(false);
            } else {
                throw new Error('API unavailable');
            }
        } catch {
            // Fallback to mock data if API is unavailable
            console.log('[IncidentSummaryWidget] Using demo data - Zabbix API unavailable');
            const mockData = generateMockIncidents();
            setIncidents(mockData.slice(0, maxIncidents));
            setDemoMode(true);
        } finally {
            setLoading(false);
        }
    }, [maxIncidents]);

    // Helper to map Zabbix severity to our unified format
    function mapZabbixSeverity(severity: string): UnifiedIncident['severity'] {
        const map: Record<string, UnifiedIncident['severity']> = {
            '5': 'disaster',
            '4': 'high',
            '3': 'average',
            '2': 'warning',
            '1': 'info',
            '0': 'info',
        };
        return map[severity] || 'info';
    }

    useEffect(() => {
        fetchIncidents();
        const interval = setInterval(fetchIncidents, autoRefreshMs);
        return () => clearInterval(interval);
    }, [fetchIncidents, autoRefreshMs]);

    const handleAcknowledge = async (incidentId: string) => {
        if (onAcknowledge) {
            await onAcknowledge(incidentId);
        }
        setIncidents(prev =>
            prev.map(i => (i.id === incidentId ? { ...i, acknowledged: true } : i))
        );
    };

    const filteredIncidents = useMemo(() => {
        let result = incidents;
        if (filter === 'unacknowledged') {
            result = result.filter(i => !i.acknowledged);
        }
        if (sourceFilter) {
            result = result.filter(i => i.source === sourceFilter);
        }
        // Sort by severity (disaster first) then by timestamp (newest first)
        const severityOrder = ['disaster', 'high', 'average', 'warning', 'info'];
        return result.sort((a, b) => {
            const sevDiff = severityOrder.indexOf(a.severity) - severityOrder.indexOf(b.severity);
            if (sevDiff !== 0) return sevDiff;
            return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
        });
    }, [incidents, filter, sourceFilter]);

    // Summary stats
    const stats = useMemo(() => {
        const unack = incidents.filter(i => !i.acknowledged).length;
        const critical = incidents.filter(i => i.severity === 'disaster' || i.severity === 'high').length;
        return { total: incidents.length, unacknowledged: unack, critical };
    }, [incidents]);

    if (loading) {
        return (
            <GlassCard className={`p-6 ${className}`}>
                <div className="flex items-center justify-center h-48">
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-indigo-500" />
                </div>
            </GlassCard>
        );
    }

    return (
        <GlassCard className={`flex flex-col h-full ${className}`}>
            {/* Header */}
            <div className="p-4 border-b border-white/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-gradient-to-br from-red-500/20 to-orange-500/20 border border-red-500/30">
                            <Zap className="w-5 h-5 text-red-400" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                Unified Incidents
                                {demoMode && (
                                    <span className="px-2 py-0.5 text-[10px] font-medium text-purple-400 bg-purple-500/10 rounded border border-purple-500/30">
                                        DEMO
                                    </span>
                                )}
                            </h3>
                            <p className="text-xs text-gray-500">Aggregated from Zabbix, RADIUS, NetFlow</p>
                        </div>
                    </div>

                    {/* Stats Badges */}
                    <div className="flex items-center gap-2">
                        {stats.critical > 0 && (
                            <span className="px-2 py-1 text-xs font-bold text-rose-400 bg-rose-500/10 rounded-lg border border-rose-500/30 animate-pulse">
                                {stats.critical} Critical
                            </span>
                        )}
                        {stats.unacknowledged > 0 && (
                            <span className="px-2 py-1 text-xs font-medium text-amber-400 bg-amber-500/10 rounded-lg border border-amber-500/30">
                                {stats.unacknowledged} Unack
                            </span>
                        )}
                    </div>
                </div>

                {/* Filters */}
                <div className="flex items-center gap-2 mt-3">
                    <button
                        onClick={() => setFilter('unacknowledged')}
                        className={`px-3 py-1 text-xs rounded-lg transition-colors ${filter === 'unacknowledged'
                            ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                            : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                    >
                        <Filter className="w-3 h-3 inline mr-1" />
                        Unacknowledged
                    </button>
                    <button
                        onClick={() => setFilter('all')}
                        className={`px-3 py-1 text-xs rounded-lg transition-colors ${filter === 'all'
                            ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                            : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                    >
                        All
                    </button>

                    <div className="h-4 w-px bg-white/10 mx-1" />

                    {(['zabbix', 'radius', 'netflow'] as const).map(source => {
                        const Icon = SOURCE_ICONS[source];
                        return (
                            <button
                                key={source}
                                onClick={() => setSourceFilter(sourceFilter === source ? null : source)}
                                className={`p-1.5 rounded-lg transition-colors ${sourceFilter === source
                                    ? 'bg-indigo-500/20 text-indigo-400'
                                    : 'bg-white/5 text-gray-500 hover:text-gray-300'
                                    }`}
                                title={source.charAt(0).toUpperCase() + source.slice(1)}
                            >
                                <Icon className="w-3.5 h-3.5" />
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Incidents List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
                <AnimatePresence>
                    {filteredIncidents.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full py-12 text-gray-500">
                            <CheckCircle className="w-12 h-12 text-emerald-400 mb-3" />
                            <p className="font-medium">All Clear</p>
                            <p className="text-xs">No incidents matching filter</p>
                        </div>
                    ) : (
                        filteredIncidents.map((incident, idx) => {
                            const config = SEVERITY_CONFIG[incident.severity];
                            const SourceIcon = SOURCE_ICONS[incident.source];
                            const SeverityIcon = config.icon;

                            return (
                                <motion.div
                                    key={incident.id}
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 20 }}
                                    transition={{ delay: idx * 0.03 }}
                                    className={`group p-3 rounded-xl border transition-all ${config.border} ${config.bg} hover:bg-white/[0.03]`}
                                >
                                    <div className="flex items-start gap-3">
                                        {/* Severity Icon */}
                                        <div className={`p-2 rounded-lg ${config.bg}`}>
                                            <SeverityIcon className={`w-4 h-4 ${config.color}`} />
                                        </div>

                                        {/* Content */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <h4 className="text-sm font-semibold text-white truncate">
                                                    {incident.title}
                                                </h4>
                                                <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold ${config.color} ${config.bg}`}>
                                                    {config.label}
                                                </span>
                                            </div>
                                            <p className="text-xs text-gray-400 line-clamp-1">
                                                {incident.description}
                                            </p>

                                            {/* Meta Info */}
                                            <div className="flex items-center gap-3 mt-2 text-[10px] text-gray-500">
                                                <span className="flex items-center gap-1">
                                                    <SourceIcon className="w-3 h-3" />
                                                    {incident.source}
                                                </span>
                                                {incident.host && (
                                                    <span className="flex items-center gap-1">
                                                        <Server className="w-3 h-3" />
                                                        {incident.host}
                                                    </span>
                                                )}
                                                <span className="flex items-center gap-1">
                                                    <Clock className="w-3 h-3" />
                                                    {incident.duration || new Date(incident.timestamp).toLocaleTimeString()}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {!incident.acknowledged && (
                                                <button
                                                    onClick={() => handleAcknowledge(incident.id)}
                                                    className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                                                    title="Acknowledge"
                                                >
                                                    <CheckCircle className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            {incident.externalLink && (
                                                <a
                                                    href={incident.externalLink}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors"
                                                    title="Open in source system"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })
                    )}
                </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-white/5 text-center">
                <a
                    href="/monitoring"
                    className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                >
                    View All Incidents →
                </a>
            </div>
        </GlassCard>
    );
}

export default IncidentSummaryWidget;
