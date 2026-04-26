
'use client';

/**
 * [NOC] Unified Incident Summary Widget
 *
 * Aggregates and prioritizes incidents from:
 * - Zabbix (infrastructure monitoring)
 * - RADIUS (authentication failures)
 * - NetFlow (traffic anomalies)
 *
 * Uses BaseWidget for standardization.
 */

import React, { useState, useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';
import { AnimatePresence, motion } from 'framer-motion';
import {
    ShieldAlert,
    Wifi,
    Server,
    Bell,
    AlertTriangle,
    AlertCircle,
    Info,
    Filter,
    Clock,
    CheckCircle,
    ExternalLink
} from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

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

interface IncidentSummaryWidgetProps extends Partial<BaseWidgetProps> {
    maxIncidents?: number;
    autoRefreshMs?: number;
    onAcknowledge?: (incidentId: string) => Promise<void>;
    className?: string; // Explicitly add className since BaseWidgetProps doesn't have it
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
        bg: 'bg-[rgba(244,63,94,0.1)]',
        border: 'border-[rgba(244,63,94,0.3)]',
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

export function IncidentSummaryWidget(props: IncidentSummaryWidgetProps) {
    const { maxIncidents = 10, autoRefreshMs = 30000, onAcknowledge, className, ...baseProps } = props;

    // Local state for filters and acknowledgements
    const [filter, setFilter] = useState<'all' | 'unacknowledged'>('unacknowledged');
    const [sourceFilter, setSourceFilter] = useState<string | null>(null);
    const [localAckSet, setLocalAckSet] = useState<Set<string>>(new Set());

    // Fetch data via hook
    const { data: serverIncidents, state: widgetState, refresh } = useWidgetData<UnifiedIncident[]>({
        queryKey: ['incident-summary', String(maxIncidents)],
        refreshInterval: autoRefreshMs / 1000,
        fetchFn: async () => {
            // Fetch from real API using standardized client
            // Note: We might want to expand this to fetch from multiple sources in parallel in the future
            // For now, we replicate existing Zabbix-only logic or mocked multi-source if API expands
            try {
                const rawList = await apiFetch<unknown[]>(`/zabbix/problems?limit=${maxIncidents}`);

                return (rawList as Record<string, unknown>[]).map((p) => ({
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
            } catch (err) {
                // If API fails, return empty array but specific error handling is done by useWidgetData
                throw err;
            }
        }
    });

    const handleAcknowledge = async (incidentId: string) => {
        if (onAcknowledge) {
            await onAcknowledge(incidentId);
        }
        // Update local state to immediately reflect change
        setLocalAckSet(prev => new Set(prev).add(incidentId));
        // Optionally trigger refresh
        // refresh();
    };

    // Merge server data with local acknowledgements and sort
    const processedIncidents = useMemo(() => {
        const raw = serverIncidents || [];
        const merged = raw.map(i => ({
            ...i,
            acknowledged: i.acknowledged || localAckSet.has(i.id)
        }));

        let result = merged;

        // Apply Filters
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
    }, [serverIncidents, localAckSet, filter, sourceFilter]);

    // Summary stats
    const stats = useMemo(() => {
        const raw = serverIncidents || [];
        const merged = raw.map(i => ({
            ...i,
            acknowledged: i.acknowledged || localAckSet.has(i.id)
        }));

        const unack = merged.filter(i => !i.acknowledged).length;
        const critical = merged.filter(i => i.severity === 'disaster' || i.severity === 'high').length;
        return { total: merged.length, unacknowledged: unack, critical };
    }, [serverIncidents, localAckSet]);

    return (
        <BaseWidget
            id="incident-summary"
            title="Unified Incidents"
            {...baseProps}
            className={className}
            state={widgetState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'monitoring', // Use category instead of icon
                colorScheme: stats.critical > 0 ? 'danger' : (stats.unacknowledged > 0 ? 'warning' : 'success')
            }}
            action={
                <div className="flex items-center gap-2">
                    {stats.critical > 0 && (
                        <span className="px-2 py-1 text-[10px] font-bold text-rose-400 bg-[rgba(244,63,94,0.1)] rounded-lg border border-[rgba(244,63,94,0.3)] animate-pulse">
                            {stats.critical} Critical
                        </span>
                    )}
                    {stats.unacknowledged > 0 && (
                        <span className="px-2 py-1 text-[10px] font-medium text-amber-400 bg-amber-500/10 rounded-lg border border-amber-500/30">
                            {stats.unacknowledged} Unack
                        </span>
                    )}
                </div>
            }
        >
            <div className="flex flex-col h-full">
                {/* Custom Filters Bar */}
                <div className="flex items-center gap-2 mb-3 pb-3 border-b border-[rgba(255,255,255,0.05)]">
                    <button
                        onClick={() => setFilter('unacknowledged')}
                        className={`px-3 py-1 text-xs rounded-lg transition-colors ${filter === 'unacknowledged'
                            ? 'bg-[rgba(79,70,229,0.2)] text-indigo-400 border border-[rgba(79,70,229,0.3)]'
                            : 'bg-[rgba(255,255,255,0.05)] text-gray-400 hover:bg-[rgba(255,255,255,0.1)]'
                            }`}
                    >
                        <Filter className="w-3 h-3 inline mr-1" />
                        Unacknowledged
                    </button>
                    <button
                        onClick={() => setFilter('all')}
                        className={`px-3 py-1 text-xs rounded-lg transition-colors ${filter === 'all'
                            ? 'bg-[rgba(79,70,229,0.2)] text-indigo-400 border border-[rgba(79,70,229,0.3)]'
                            : 'bg-[rgba(255,255,255,0.05)] text-gray-400 hover:bg-[rgba(255,255,255,0.1)]'
                            }`}
                    >
                        All
                    </button>

                    <div className="h-4 w-px bg-[rgba(255,255,255,0.1)] mx-1" />

                    {(['zabbix', 'radius', 'netflow'] as const).map(source => {
                        const Icon = SOURCE_ICONS[source];
                        return (
                            <button
                                key={source}
                                onClick={() => setSourceFilter(sourceFilter === source ? null : source)}
                                className={`p-1.5 rounded-lg transition-colors ${sourceFilter === source
                                    ? 'bg-[rgba(79,70,229,0.2)] text-indigo-400'
                                    : 'bg-[rgba(255,255,255,0.05)] text-gray-500 hover:text-gray-300'
                                    }`}
                                title={source.charAt(0).toUpperCase() + source.slice(1)}
                            >
                                <Icon className="w-3.5 h-3.5" />
                            </button>
                        );
                    })}
                </div>

                {/* Incidents List */}
                <div className="flex-1 space-y-2 overflow-y-auto custom-scrollbar">
                    <AnimatePresence mode='popLayout'>
                        {/* 
                            Note: We check processedIncidents because standard widgetState handles Loading/Error/Empty(Data)
                            But if filters hide all items, we need a "No matches" state here.
                        */}
                        {processedIncidents.length === 0 ? (
                            <div className="py-8">
                                {serverIncidents?.length === 0 ? (
                                    <WidgetStates.NoAlerts />
                                ) : (
                                    <WidgetStates.Empty
                                        variant="no-results"
                                        message="No incidents match your filter."
                                    />
                                )}
                            </div>
                        ) : (
                            processedIncidents.map((incident, idx) => {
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
                                        className={`group p-3 rounded-xl border transition-all ${config.border} ${config.bg} hover:bg-[rgba(255,255,255,0.03)]`}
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
                                                        className="p-1.5 rounded-lg bg-[rgba(16,185,129,0.1)] text-emerald-400 hover:bg-[rgba(16,185,129,0.2)] transition-colors"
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
                <div className="p-3 border-t border-[rgba(255,255,255,0.05)] text-center">
                    <a
                        href="/monitoring"
                        className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                    >
                        View All Incidents →
                    </a>
                </div>
            </div>
        </BaseWidget>
    );
}

export default IncidentSummaryWidget;
