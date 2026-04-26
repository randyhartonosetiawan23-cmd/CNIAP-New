/**
 * Standardized Zabbix Monitoring Widgets - CNIAP v2
 * 
 * Includes ProblemStatusWidget and HostNavigator refactored for BaseWidget architecture.
 */

"use client";

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { Badge } from "@/components/ui/Badge";
import {
    CheckCircle,
    Server,
    Search,
    ShieldAlert
} from "lucide-react";
import type { BaseWidgetProps } from '@/types/widget-base';

// --- Gauge Widget ---

interface GaugeWidgetProps extends BaseWidgetProps {
    value?: number;
    min?: number;
    max?: number;
    unit?: string;
    thresholds?: {
        warning: number;
        critical: number;
    };
}

export function GaugeWidget(props: GaugeWidgetProps) {
    const value = props.value ?? (props.config?.dataSource?.params?.value as number) ?? 0;
    const min = props.min ?? 0;
    const max = props.max ?? 100;
    const unit = props.unit || "%";
    const thresholds = props.thresholds || { warning: 70, critical: 90 };

    const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

    const getColor = () => {
        if (value >= thresholds.critical) return "#ef4444";
        if (value >= thresholds.warning) return "#f59e0b";
        return "#10b981";
    };

    // SVG Arc calculation
    const radius = 70;
    const strokeWidth = 12;
    const circumference = radius * Math.PI;
    const strokeDasharray = circumference;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    return (
        <BaseWidget {...props} state={{ status: 'idle', lastUpdated: new Date() }} contentClassName="flex flex-col items-center justify-center p-6">
            <div className="relative inline-block">
                <svg width="160" height="100" viewBox="0 0 160 100" className="transform rotate-0">
                    <path
                        d="M 10 90 A 70 70 0 0 1 150 90"
                        fill="none"
                        stroke="rgba(255,255,255,0.05)"
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                    />
                    <path
                        d="M 10 90 A 70 70 0 0 1 150 90"
                        fill="none"
                        stroke={getColor()}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                        className="transition-all duration-1000 ease-out"
                    />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-end pb-2">
                    <span className="text-3xl font-black text-white">
                        {value.toFixed(1)}{unit}
                    </span>
                </div>
            </div>
            {
                props.config?.title && (
                    <div className="mt-4 px-3 py-1 rounded-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] text-[10px] uppercase font-black tracking-widest text-slate-500">
                        {props.config.title}
                    </div>
                )
            }
        </BaseWidget >
    );
}

// --- Problem Status Widget ---

interface ZabbixProblem {
    eventid: string;
    objectid: string;
    name: string;
    severity: string;
    acknowledged: string;
    clock: string;
    hosts?: Array<{ name: string }>;
}

export function ProblemStatusWidget(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<ZabbixProblem[]>({
        fetchFn: () => apiFetch<ZabbixProblem[]>('/zabbix/problems?limit=20'),
        refreshInterval: props.config?.refreshInterval || 30,
    });

    const severityMap: Record<string, { color: string; label: string; priority: number }> = {
        '5': { color: 'text-rose-500', label: 'Disaster', priority: 5 },
        '4': { color: 'text-orange-500', label: 'High', priority: 4 },
        '3': { color: 'text-amber-500', label: 'Average', priority: 3 },
        '2': { color: 'text-yellow-500', label: 'Warning', priority: 2 },
        '1': { color: 'text-blue-500', label: 'Information', priority: 1 },
        '0': { color: 'text-slate-500', label: 'Not Classified', priority: 0 },
    };

    const sortedData = React.useMemo(() => {
        if (!data) return [];
        return [...data].sort((a, b) => parseInt(b.severity) - parseInt(a.severity));
    }, [data]);

    return (
        <BaseWidget
            {...props}
            state={state}
            onRefresh={refresh}
            contentClassName="p-0 flex flex-col"
        >
            <div className="flex-1 overflow-auto custom-scrollbar">
                {sortedData.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full py-10 text-slate-500">
                        <CheckCircle className="w-10 h-10 mb-2 text-emerald-500 opacity-[0.2]" />
                        <p className="text-xs font-bold uppercase tracking-tighter">System All Clear</p>
                    </div>
                ) : (
                    <div className="divide-y divide-[rgba(255,255,255,0.05)]">
                        {sortedData.map((problem) => {
                            const config = severityMap[problem.severity] || severityMap['0'];
                            return (
                                <div key={problem.eventid} className="p-3 hover:bg-[rgba(255,255,255,0.05)] transition-colors group">
                                    <div className="flex items-start gap-3">
                                        <div className={config.color}>
                                            <ShieldAlert className="w-4 h-4 mt-0.5" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-slate-200 line-clamp-2">{problem.name}</p>
                                            <div className="flex items-center gap-2 mt-1 opacity-[0.6]">
                                                <span className="text-[10px] font-mono">{problem.hosts?.[0]?.name || 'Unknown Host'}</span>
                                                <span className="w-1 h-1 rounded-full bg-slate-600" />
                                                <span className="text-[10px]">{new Date(parseInt(problem.clock) * 1000).toLocaleTimeString()}</span>
                                            </div>
                                        </div>
                                        <Badge variant="outline" className={`${config.color} border-current/20 bg-current/5 text-[9px] h-4 font-black uppercase`}>
                                            {config.label}
                                        </Badge>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </BaseWidget>
    );
}

// --- Host Navigator Widget ---

interface ZabbixHost {
    hostid: string;
    host: string;
    name: string;
    status: string;
    available: string;
}

export function HostNavigator(props: BaseWidgetProps) {
    const { data, state, refresh } = useWidgetData<ZabbixHost[]>({
        fetchFn: () => apiFetch<ZabbixHost[]>('/zabbix/hosts?limit=50'),
        refreshInterval: props.config?.refreshInterval || 60,
    });

    const [search, setSearch] = React.useState('');

    const filteredData = React.useMemo(() => {
        if (!data) return [];
        return data.filter(h =>
            h.name.toLowerCase().includes(search.toLowerCase()) ||
            h.host.toLowerCase().includes(search.toLowerCase())
        );
    }, [data, search]);

    return (
        <BaseWidget
            {...props}
            state={state}
            onRefresh={refresh}
            contentClassName="p-0 flex flex-col h-full"
        >
            <div className="p-3 border-b border-[rgba(255,255,255,0.05)] bg-[rgba(2,6,23,0.2)]">
                <div className="relative group">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-500 group-focus-within:text-primary transition-colors" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search Infrastructure Hostname..."
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-[rgba(255,255,255,0.05)] rounded-lg text-xs focus:outline-none focus:border-[rgba(6,182,212,0.5)] transition-all placeholder:text-slate-600"
                    />
                </div>
            </div>

            <div className="flex-1 overflow-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 custom-scrollbar">
                {filteredData.map((host) => (
                    <button
                        key={host.hostid}
                        className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(6,182,212,0.3)] hover:bg-[rgba(6,182,212,0.05)] transition-all group text-left"
                    >
                        <div className={host.available === '1' ? 'text-emerald-500' : 'text-rose-500'}>
                            <Server className="w-5 h-5 opacity-[0.4] group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-black text-slate-200 truncate uppercase tracking-wider">{host.name}</p>
                            <p className="text-[9px] text-slate-500 font-mono truncate">{host.host}</p>
                        </div>
                        <div className={`w-1.5 h-1.5 rounded-full ${host.available === '1' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-rose-500 opacity-[0.2] animate-pulse'}`} />
                    </button>
                ))}
            </div>
        </BaseWidget>
    );
}
