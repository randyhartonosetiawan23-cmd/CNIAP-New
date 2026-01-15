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

import { GlassCard } from '@/components/ui/GlassCard';
import { AnimatePresence, motion } from 'framer-motion';
import {
    AlertCircle,
    AlertTriangle,
    Bell,
    CheckCircle,
    Clock,
    ExternalLink,
    Filter,
    Info,
    Server,
    ShieldAlert,
    Wifi,
    Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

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
    const [noData, setNoData] = useState(false);

    const fetchIncidents = useCallback(async () => {
        try {
            // Fetch from real API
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
                setNoData(transformed.length === 0);
            } else {
                throw new Error('API unavailable');
            }
        } catch (err) {
            // Set empty state when API is unavailable
            if (process.env.NODE_ENV === 'development') {
                console.debug('[IncidentSummaryWidget] Zabbix API unavailable:', err);
            }
            setIncidents([]);
            setNoData(true);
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

    if (noData && incidents.length === 0) {
        return (
            <GlassCard className={`p-6 ${className}`}>
                <div className="flex items-center gap-3 mb-4">
                    <div className="p-2 rounded-lg bg-linear-to-br from-red-500/20 to-orange-500/20 border border-red-500/30">
                        <Zap className="w-5 h-5 text-red-400" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-white">Unified Incidents</h3>
                        <p className="text-xs text-gray-500">Aggregated from Zabbix, RADIUS, NetFlow</p>
                    </div>
                </div>
                <div className="flex flex-col items-center justify-center h-48 border border-white/5 rounded-lg bg-white/2">
                    <AlertTriangle className="w-8 h-8 text-gray-500 mb-2 opacity-30" />
                    <p className="text-sm text-gray-500">No incident data available</p>
                    <p className="text-xs text-gray-600 mt-1">Zabbix integration may be initializing</p>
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
                        <div className="p-2 rounded-lg bg-linear-to-br from-red-500/20 to-orange-500/20 border border-red-500/30">
                            <Zap className="w-5 h-5 text-red-400" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white">
                                Unified Incidents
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
                                    className={`group p-3 rounded-xl border transition-all ${config.border} ${config.bg} hover:bg-white/3`}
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
