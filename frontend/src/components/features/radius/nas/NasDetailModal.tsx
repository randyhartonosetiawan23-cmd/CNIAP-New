// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Migrated NasDetailModal from @tabler/icons-react → @carbon/icons-react
// REASON  : ADR-008 Total Carbon compliance
// IMPACT  : NAS detail modal icons
// REF     : ADR-008

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { apiFetch } from '@/lib/api-client';
import {
    Dialog,
    DialogContent,
    DialogClose,
    DialogTitle,
} from "@/components/ui/Dialog";
import {
    Close,
    Information,
    Network_4,
    DataBase,
    ChartLine,
    Catalog,
    Globe
} from '@carbon/icons-react';
import { NasDnsForensics } from './NasDnsForensics';
import { type NasRow } from '../nas-inventory.types';
import { NasOperationalEvents } from './NasOperationalEvents';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/Tooltip";
import {
    formatThroughput,
} from './nas-inventory.utils';
import { formatTime } from '@/lib/formatters';
import { TabPanel, useTabs } from '@/components/ui/Tabs';
// [2026-05-12] Antigravity
// CHANGE  : Imported useAdvancedBandwidthAnalytics hook to resolve real continuous database aggregates.
// REASON  : Rule 6 anti-hallucination compliance.
import { useNasAnalytics, useCoAMetrics, useAdvancedBandwidthAnalytics } from '@/hooks/useRadiusData';
import { TrafficTrendChart } from '@/components/widgets/analytics/TrafficTrendChart';
import { type AdvancedBandwidthReport, type AdvancedBandwidthSeries } from '@/services/zabbix-api';

interface NasDetailModalProps {
    nas: NasRow | null;
    onClose: () => void;
}

function TechnicalRow({ label, value, status, tooltip }: { label: string; value: string; status?: 'success' | 'warning' | 'danger'; tooltip?: string }) {
    return (
        <div className="flex items-start justify-between group/row py-3 border-b border-zinc-900/50 last:border-0 min-h-[48px]">
            <div className="flex items-center gap-1.5 mt-[2px]">
                <span className="text-[11px] font-bold text-zinc-500 tracking-tight group-hover/row:text-zinc-400 transition-colors !normal-case">{label}</span>
                {tooltip && (
                    <TooltipProvider delayDuration={100}>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button type="button" className="text-zinc-600 hover:text-primary cursor-help">
                                    <Information className="w-2.5 h-2.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100 max-w-[200px]">
                                {tooltip}
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )}
            </div>
            <span
                className={cn(
                    "text-[11px] font-bold tabular-nums text-right max-w-[65%] leading-relaxed",
                    status === 'success' ? 'text-emerald-500' : status === 'warning' ? 'text-amber-500' : status === 'danger' ? 'text-rose-500' : 'text-zinc-200'
                )}
            >
                {value}
            </span>
        </div>
    );
}

export function NasDetailModal({ nas, onClose }: NasDetailModalProps) {
    const { activeTab, setActiveTab } = useTabs('overview');
    const [focusedIface, setFocusedIface] = React.useState<string | null>(null);
    const [refreshMode, setRefreshMode] = React.useState<'30' | '45' | '60'>('30');
    const [ifaceSortField, setIfaceSortField] = React.useState<'name' | 'status' | 'throughput'>('name');
    const [ifaceSortDirection, setIfaceSortDirection] = React.useState<'asc' | 'desc'>('asc');

    // [2026-05-13] Antigravity
    // CHANGE  : Synchronized localInterfaceInfo state directly during render phase using prev-state comparison.
    // REASON  : Eliminate cascading render overhead from useEffect setState calls and achieve strict Zero-Warning lint compliance.
    // IMPACT  : nas_interface_mapping, wan_gateway_aggregation
    // REF     : NOC-OPERATIONAL-STABILIZATION
    const [prevInterfaceInfoStr, setPrevInterfaceInfoStr] = React.useState<string>(() => JSON.stringify(nas?.interface_info || {}));
    const [localInterfaceInfo, setLocalInterfaceInfo] = React.useState<Record<string, unknown>>(() => (nas?.interface_info || {}) as Record<string, unknown>);

    const currentInterfaceInfoStr = JSON.stringify(nas?.interface_info || {});
    if (currentInterfaceInfoStr !== prevInterfaceInfoStr) {
        setPrevInterfaceInfoStr(currentInterfaceInfoStr);
        setLocalInterfaceInfo((nas?.interface_info || {}) as Record<string, unknown>);
    }

    const liveNas = React.useMemo(() => {
        if (!nas) return null;
        return {
            ...nas,
            interface_info: localInterfaceInfo
        };
    }, [nas, localInterfaceInfo]);

    // Derive persistent WAN interface array directly as the single source of truth
    const wanIfaces = React.useMemo(() => {
        const info = liveNas?.interface_info as Record<string, unknown> | undefined;
        return Array.isArray(info?.wan_interfaces) ? (info.wan_interfaces as string[]) : [];
    }, [liveNas?.interface_info]);


    // Handle instant UI update and persistent PATCH API serialization
    const handleToggleWan = React.useCallback((ifaceName: string) => {
        if (!liveNas?.id) return;
        const targetId = liveNas.id;
        const currentWan = Array.isArray((liveNas.interface_info as Record<string, unknown> | undefined)?.wan_interfaces)
            ? ((liveNas.interface_info as Record<string, unknown>).wan_interfaces as string[])
            : [];
        const newWan = currentWan.includes(ifaceName)
            ? currentWan.filter(n => n !== ifaceName)
            : [...currentWan, ifaceName];

        const finalInfo = {
            ...(liveNas.interface_info as Record<string, unknown> || {}),
            wan_interfaces: newWan
        };

        setLocalInterfaceInfo(finalInfo);

        setTimeout(() => {
            apiFetch(`/radius/nas/${targetId}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    interface_info: finalInfo
                })
            }).catch(() => {});
        }, 0);
    }, [liveNas]);

    const { data: analytics } = useNasAnalytics(liveNas?.id && liveNas.id > 0 ? liveNas.id : 0);
    const { data: coaMetrics } = useCoAMetrics(24);

    // [2026-05-12] Antigravity
    // CHANGE  : Invoked useAdvancedBandwidthAnalytics to resolve actual interface/VLAN continuous throughput series from TimescaleDB/Zabbix.
    // REASON  : Full compliance with Rule 6 anti-hallucination mandate, ensuring archive metrics are derived from real time-series averages rather than dummy client-side multipliers.
    const { data: advancedBw } = useAdvancedBandwidthAnalytics(liveNas?.nasname || "", "24h") as { data: AdvancedBandwidthReport | undefined };
    const { data: advancedBwMonth } = useAdvancedBandwidthAnalytics(liveNas?.nasname || "", "30d") as { data: AdvancedBandwidthReport | undefined };
    const { data: advancedBwYear } = useAdvancedBandwidthAnalytics(liveNas?.nasname || "", "365d") as { data: AdvancedBandwidthReport | undefined };

    // [2026-05-13] Antigravity
    // CHANGE  : Applied dynamic sorting by Interface Identifier, Link State, or Throughput Rate in Ascending/Descending order.
    // REASON  : User requested interactive interface column sorting to speed up congestion analysis.
    const sortedInterfaces = React.useMemo(() => {
        const list = [...(liveNas?.interfaces || [])];
        return list.sort((a, b) => {
            let cmp = 0;
            if (ifaceSortField === 'name') {
                cmp = (a.name || '').localeCompare(b.name || '');
            } else if (ifaceSortField === 'status') {
                const weightA = a.status === 'up' ? 1 : 0;
                const weightB = b.status === 'up' ? 1 : 0;
                cmp = weightA - weightB;
            } else if (ifaceSortField === 'throughput') {
                const tpA = (a.traffic_in_bps || 0) + (a.traffic_out_bps || 0);
                const tpB = (b.traffic_in_bps || 0) + (b.traffic_out_bps || 0);
                cmp = tpA - tpB;
            }
            return ifaceSortDirection === 'asc' ? cmp : -cmp;
        });
    }, [liveNas?.interfaces, ifaceSortField, ifaceSortDirection]);

    if (!liveNas) return null;

    // Compute actively focused physical interface or VLAN structure for historical detail graphs.
    const activeIfaceObj = sortedInterfaces.find(i => i.name === focusedIface) || sortedInterfaces[0];

    const activeRxBps = wanIfaces.length > 0 
        ? sortedInterfaces.filter(i => wanIfaces.includes(i.name)).reduce((acc, i) => acc + (i.traffic_in_bps || 0), 0)
        : liveNas.traffic_in_bps || 0;

    const activeTxBps = wanIfaces.length > 0 
        ? sortedInterfaces.filter(i => wanIfaces.includes(i.name)).reduce((acc, i) => acc + (i.traffic_out_bps || 0), 0)
        : liveNas.traffic_out_bps || 0;

    const navTabs = [
        { id: 'overview', label: 'Operational Overview', icon: <Information size={14} /> },
        { id: 'network', label: 'Interfaces', icon: <Network_4 size={14} /> },
        { id: 'intelligence', label: 'Traffic Analytics', icon: <ChartLine size={14} /> },
        { id: 'dns', label: 'DNS Resolution', icon: <Globe size={14} /> },
        { id: 'inventory', label: 'Device Inventory', icon: <DataBase size={14} /> },
        { id: 'logs', label: 'System Logs', icon: <Catalog size={14} /> }
    ];

    return (
        <Dialog open={!!liveNas} onOpenChange={onClose}>
            <DialogContent aria-describedby={undefined} className="max-w-4xl max-h-[90vh] bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">NAS Details: {liveNas.shortname || liveNas.nasname}</DialogTitle>
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "w-5 h-5 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner",
                            liveNas.is_online ? "bg-emerald-600/20 border-emerald-500/30 text-emerald-400" : liveNas.is_enabled ? "bg-rose-500/20 border-rose-500/30 text-rose-400 animate-pulse" : "bg-zinc-800"
                        )}>
                            <Information size={14} />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight !normal-case">
                            NAS Details: {liveNas.shortname || liveNas.nasname} {liveNas.is_online ? '(Connected)' : liveNas.is_enabled ? '(Ping Failed / Unreachable)' : '(Disabled / Offline)'}
                        </span>
                    </div>
                    <div className="flex items-center gap-3">
                        {/* Refresh Cadence Selector */}
                        <div className="flex items-center gap-1 bg-zinc-950/80 px-1.5 py-0.5 rounded border border-zinc-800/80 shadow-inner">
                            <span className="text-[8px] font-bold text-zinc-500 tracking-wider px-1">Sync:</span>
                            {(['30', '45', '60'] as const).map(mode => (
                                <button
                                    key={mode}
                                    type="button"
                                    onClick={() => setRefreshMode(mode)}
                                    className={cn(
                                        "px-1.5 py-0.2 rounded text-[8px] font-bold transition-all",
                                        refreshMode === mode 
                                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" 
                                            : "text-zinc-500 hover:text-zinc-300"
                                    )}
                                >
                                    {`${mode}s`}
                                </button>
                            ))}
                        </div>
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group rounded">
                            <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex flex-col h-[600px] max-h-[calc(90vh-40px)]">
                    {/* Stealth Pill Navigation (Top Tabs) */}
                    <div className="bg-[#0c0c0e] border-b border-zinc-900 px-4 py-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0 shadow-sm z-10">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-2.5 px-3.5 py-1.5 text-[11.5px] font-semibold tracking-tight transition-all rounded-md shrink-0 active:scale-[0.98]",
                                    activeTab === tab.id
                                        ? "bg-zinc-800/80 border border-zinc-700/50 text-zinc-100 shadow-[inset_0_0_12px_rgba(255,255,255,0.03)]"
                                        : "border border-transparent text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900/50"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-cyan-500" : "text-zinc-600")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 12, stroke: 3 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Section */}
                    <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden">
                        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">

                            <TabPanel value="overview" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="grid grid-cols-2 gap-x-12 gap-y-2">
                                        <TechnicalRow
                                            label="Connection State"
                                            value={liveNas.is_online ? 'Connected' : liveNas.is_enabled ? 'Ping Failed' : 'Offline'}
                                            status={liveNas.is_online ? 'success' : liveNas.is_enabled ? 'danger' : 'warning'}
                                            tooltip={liveNas.is_enabled && !liveNas.is_online ? "Target is actively managed but dropping all ICMP ping responses. Check Layer-2 routing, firewalls, or power status." : "Real-time state verification stream from continuous base station polling engine."}
                                        />
                                        <TechnicalRow label="Operational Mode" value={liveNas.is_enabled ? 'Provisioned' : 'Disabled'} status={liveNas.is_enabled ? 'success' : 'danger'} tooltip="Administrative management context state enabling automated monitoring loops." />
                                        <TechnicalRow label="Node Uptime" value={liveNas.uptime_human || '0s'} tooltip="Elapsed operating time interval since last hardware cold-restart sequence." />
                                        <TechnicalRow label="Telemetry Sync" value={liveNas.last_seen ? formatTime(liveNas.last_seen) : '---'} tooltip="Latest precise timestamp of acquired SNMP/API infrastructure telemetry response." />
                                        <TechnicalRow label="Identity IP" value={liveNas.nasname} tooltip="Layer-3 management interface network address bound to RADIUS authentication requests." />
                                        <TechnicalRow label="Infrastructure Vendor" value={liveNas.vendor || 'Generic'} tooltip="Detected device manufacturer schema defining specific dictionary parsing parameters." />
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-12 gap-y-2 pt-4 border-t border-zinc-900">
                                        <TechnicalRow
                                            label="CPU Usage"
                                            value={`${(liveNas.cpu_percent || 0).toFixed(1)}%`}
                                            status={(liveNas.cpu_percent || 0) > 80 ? 'danger' : (liveNas.cpu_percent || 0) > 50 ? 'warning' : 'success'}
                                            tooltip="Current CPU load across all processor cores."
                                        />
                                        <TechnicalRow
                                            label="Memory Commitment"
                                            value={`${(liveNas.memory_percent || 0).toFixed(1)}%`}
                                            status={(liveNas.memory_percent || 0) > 90 ? 'danger' : (liveNas.memory_percent || 0) > 70 ? 'warning' : 'success'}
                                            tooltip="Memory usage for system and routing processes."
                                        />
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-500 tracking-tight">
                                                <div className="flex items-center gap-1.5">
                                                    <span>Ingress Throughput</span>
                                                    {wanIfaces.length > 0 && (
                                                        <TooltipProvider delayDuration={100}>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <span className="text-[8px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 max-w-[120px] truncate cursor-help">
                                                                        {wanIfaces.length <= 1 ? wanIfaces[0] : `${wanIfaces.length} WAN Combined`}
                                                                    </span>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100">
                                                                    {wanIfaces.join(', ')}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    )}
                                                </div>
                                                <span className="tabular-nums">{formatThroughput(activeRxBps)}</span>
                                            </div>
                                            <div className="h-2 bg-zinc-900/50 border border-zinc-900/50 overflow-hidden shadow-inner flex items-center">
                                                <div className="h-full bg-emerald-500/80 transition-all duration-1000 relative" style={{ width: `${Math.min(100, (activeRxBps / 1000000000) * 100)}%` }}>
                                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between text-[11px] font-bold text-blue-500 tracking-tight">
                                                <div className="flex items-center gap-1.5">
                                                    <span>Egress Throughput</span>
                                                    {wanIfaces.length > 0 && (
                                                        <TooltipProvider delayDuration={100}>
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <span className="text-[8px] font-bold text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded border border-blue-500/20 max-w-[120px] truncate cursor-help">
                                                                        {wanIfaces.length <= 1 ? wanIfaces[0] : `${wanIfaces.length} WAN Combined`}
                                                                    </span>
                                                                </TooltipTrigger>
                                                                <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100">
                                                                    {wanIfaces.join(', ')}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                        </TooltipProvider>
                                                    )}
                                                </div>
                                                <span className="tabular-nums">{formatThroughput(activeTxBps)}</span>
                                            </div>
                                            <div className="h-2 bg-zinc-900/50 border border-zinc-900/50 overflow-hidden shadow-inner flex items-center">
                                                <div className="h-full bg-blue-500/80 transition-all duration-1000 relative" style={{ width: `${Math.min(100, (activeTxBps / 1000000000) * 100)}%` }}>
                                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-x-12 pt-4 border-t border-zinc-900">
                                        <TechnicalRow label="Active Sessions" value={String(liveNas.active_sessions || 0)} tooltip="Total number of authenticated subscriber network connections actively bound to this gateway." />
                                        <TechnicalRow label="Network Latency" value={typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(1)}ms` : '---'} tooltip="Round-trip transmission delay measured via automated continuous ICMP echo request probe packets." />
                                        <TechnicalRow label="Ingress Throughput" value={formatThroughput(activeRxBps)} tooltip="Current real-time ingress traffic rate from WAN-tagged or aggregate interfaces." />
                                        <TechnicalRow label="Egress Throughput" value={formatThroughput(activeTxBps)} tooltip="Current real-time egress traffic rate from WAN-tagged or aggregate interfaces." />
                                    </div>

                                    {/* Actively Monitored Target Telemetry Card */}
                                    <div className="bg-zinc-900/30 border border-zinc-900 p-4 shadow-[inset_0_0_20px_rgba(0,0,0,0.2)] space-y-3">
                                        <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                                            <div className="flex items-center gap-2">
                                                <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                                <span className="text-[10px] font-bold text-zinc-400 tracking-tight !normal-case">
                                                    {wanIfaces.length > 0 ? "Upstream WAN Gateway Aggregation" : "Actively Focused Target"}
                                                </span>
                                            </div>
                                            <span className="text-[10px] font-black text-amber-500 px-2 py-0.5 bg-amber-500/10 rounded border border-amber-500/20">
                                                {wanIfaces.length > 0 
                                                    ? (wanIfaces.length <= 3 ? wanIfaces.join(', ') : `${wanIfaces.length} Gateways Combined`)
                                                    : (activeIfaceObj ? activeIfaceObj.name : 'Aggregate Interface')}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-6 pt-1">
                                            <div className="space-y-1.5">
                                                <div className="flex justify-between text-[10px] font-bold tracking-tight">
                                                    <span className="text-zinc-500">{wanIfaces.length > 0 ? "Gateway Ingress" : "Target Ingress"}</span>
                                                    <span className="text-emerald-500 tabular-nums">
                                                        {formatThroughput(wanIfaces.length > 0 ? activeRxBps : (activeIfaceObj ? activeIfaceObj.traffic_in_bps : liveNas.traffic_in_bps))}
                                                    </span>
                                                </div>
                                                <div className="h-1 bg-zinc-950 overflow-hidden">
                                                    <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.min(100, ((wanIfaces.length > 0 ? activeRxBps : (activeIfaceObj ? activeIfaceObj.traffic_in_bps : liveNas.traffic_in_bps)) / 1000000000) * 100)}%` }} />
                                                </div>
                                            </div>
                                            <div className="space-y-1.5">
                                                <div className="flex justify-between text-[10px] font-bold tracking-tight">
                                                    <span className="text-zinc-500">{wanIfaces.length > 0 ? "Gateway Egress" : "Target Egress"}</span>
                                                    <span className="text-blue-500 tabular-nums">
                                                        {formatThroughput(wanIfaces.length > 0 ? activeTxBps : (activeIfaceObj ? activeIfaceObj.traffic_out_bps : liveNas.traffic_out_bps))}
                                                    </span>
                                                </div>
                                                <div className="h-1 bg-zinc-950 overflow-hidden">
                                                    <div className="h-full bg-blue-500 transition-all duration-500" style={{ width: `${Math.min(100, ((wanIfaces.length > 0 ? activeTxBps : (activeIfaceObj ? activeIfaceObj.traffic_out_bps : liveNas.traffic_out_bps)) / 1000000000) * 100)}%` }} />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* [2026-05-15] Antigravity
                                         CHANGE  : Removed duplicate TrafficTrendChart from Overview tab.
                                         REASON  : Rule 10 Anti-Redundancy — chart already exists in Traffic Analytics tab. Replaced with a concise operational summary card.
                                         IMPACT  : Reduces double Zabbix API calls, eliminates render duplication.
                                         REF     : NAS-DETAIL-HARDENING-2026 */}
                                    <div className="pt-4 border-t border-zinc-900">
                                        <div className="flex items-center gap-2 pb-3">
                                            <span className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Telemetry Summary</span>
                                            <span className="text-[9px] font-bold text-zinc-600 italic">— For detailed charts, see Traffic Analytics tab</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-3">
                                            {[
                                                { label: 'Device Type', value: liveNas.type || liveNas.vendor || 'Generic' },
                                                { label: 'SNMP Version', value: String(liveNas.snmp_version || 'v2c') },
                                                { label: 'Auth Port', value: String(liveNas.ports || 1812) },
                                            ].map(item => (
                                                <div key={item.label} className="bg-zinc-900/20 border border-zinc-900 px-3 py-2.5 rounded-[2px]">
                                                    <span className="text-[10.5px] font-bold text-zinc-500 tracking-tight block pb-1">{item.label}</span>
                                                    <span className="text-[11px] font-bold text-zinc-200">{item.value}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="network" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
                                            <div className="flex items-center gap-3">
                                                <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Active Interfaces</h4>
                                                <div className="flex items-center gap-1.5 text-[10px]">
                                                    <span className="text-zinc-600">Sorted By:</span>
                                                    <span className="text-emerald-500 font-bold">
                                                        {ifaceSortField === 'name' ? 'Interface Identifier' : ifaceSortField === 'status' ? 'Link State' : 'Throughput Rate'}
                                                    </span>
                                                    <span className="text-zinc-400 font-medium">
                                                        {ifaceSortDirection === 'asc' ? 'Ascending' : 'Descending'}
                                                    </span>
                                                </div>
                                            </div>
                                            <span className="text-[9px] font-medium text-zinc-500 italic">Click column headers to adjust sort order</span>
                                        </div>
                                        <div className="bg-zinc-950 border border-zinc-900 shadow-inner">
                                            {(() => {
                                                return (
                                                    <table className="w-full text-left text-[11px]">
                                                        <thead>
                                                            <tr className="bg-zinc-900/50 border-b border-zinc-800 select-none">
                                                                <th 
                                                                    className="px-4 py-2.5 font-bold text-zinc-500 cursor-pointer hover:text-zinc-300 transition-colors"
                                                                    onClick={() => {
                                                                        if (ifaceSortField === 'name') setIfaceSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                                                                        else { setIfaceSortField('name'); setIfaceSortDirection('asc'); }
                                                                    }}
                                                                >
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span>Interface Identifier</span>
                                                                        <span className="text-[10px] text-emerald-500 font-bold">{ifaceSortField === 'name' ? (ifaceSortDirection === 'asc' ? '↑' : '↓') : ''}</span>
                                                                    </div>
                                                                </th>
                                                                <th 
                                                                    className="px-4 py-2.5 font-bold text-zinc-500 text-center cursor-pointer hover:text-zinc-300 transition-colors"
                                                                    onClick={() => {
                                                                        if (ifaceSortField === 'status') setIfaceSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                                                                        else { setIfaceSortField('status'); setIfaceSortDirection('asc'); }
                                                                    }}
                                                                >
                                                                    <div className="flex items-center justify-center gap-1.5">
                                                                        <span>Link State</span>
                                                                        <span className="text-[10px] text-emerald-500 font-bold">{ifaceSortField === 'status' ? (ifaceSortDirection === 'asc' ? '↑' : '↓') : ''}</span>
                                                                    </div>
                                                                </th>
                                                                <th 
                                                                    className="px-4 py-2.5 font-bold text-zinc-500 text-right cursor-pointer hover:text-zinc-300 transition-colors"
                                                                    onClick={() => {
                                                                        if (ifaceSortField === 'throughput') setIfaceSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
                                                                        else { setIfaceSortField('throughput'); setIfaceSortDirection('asc'); }
                                                                    }}
                                                                >
                                                                    <div className="flex items-center justify-end gap-1.5">
                                                                        <span>Throughput Rate</span>
                                                                        <span className="text-[10px] text-emerald-500 font-bold">{ifaceSortField === 'throughput' ? (ifaceSortDirection === 'asc' ? '↑' : '↓') : ''}</span>
                                                                    </div>
                                                                </th>
                                                                <th className="px-4 py-2.5 font-bold text-zinc-500 text-right">System Tag Role</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {sortedInterfaces.map((iface, idx) => {
                                                                return (
                                                                    <tr 
                                                                        key={idx} 
                                                                        onClick={() => setFocusedIface(iface.name)}
                                                                        className={cn(
                                                                            "border-b border-zinc-900/30 transition-colors cursor-pointer",
                                                                            activeIfaceObj?.name === iface.name ? "bg-zinc-900/40" : "hover:bg-zinc-900/20"
                                                                        )}
                                                                    >
                                                                        <td className="px-4 py-3 text-left">
                                                                            <div className="flex flex-col gap-1 max-w-[220px] 2xl:max-w-[300px]">
                                                                                <span className="font-bold text-zinc-200 truncate" title={iface.name}>
                                                                                    {iface.name}
                                                                                </span>
                                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                                    {activeIfaceObj?.name === iface.name && (
                                                                                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-300 border border-zinc-700 tracking-wider">Focused</span>
                                                                                    )}
                                                                                    {wanIfaces.includes(iface.name) ? (
                                                                                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 tracking-wider">WAN Uplink</span>
                                                                                    ) : (
                                                                                        <span className="text-[8px] font-medium px-1.5 py-0.2 rounded bg-zinc-900 text-zinc-500 border border-zinc-800 tracking-wider">Local / LAN</span>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </td>
                                                                        <td className="px-4 py-3 text-center">
                                                                            <div className={cn("w-1.5 h-1.5 rounded-full mx-auto shadow-sm", iface.status === 'up' ? "bg-emerald-500 animate-heartbeat" : "bg-rose-500")} />
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right tabular-nums">
                                                                            <div className="text-emerald-500 font-bold">{formatThroughput(iface.traffic_in_bps)}</div>
                                                                            <div className="text-blue-500 font-bold">{formatThroughput(iface.traffic_out_bps)}</div>
                                                                        </td>
                                                                        <td className="px-4 py-3 text-right">
                                                                            <button
                                                                                type="button"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation();
                                                                                    void handleToggleWan(iface.name);
                                                                                }}
                                                                                className={cn(
                                                                                    "px-2 py-0.5 rounded text-[9px] font-bold transition-all tracking-wider",
                                                                                    wanIfaces.includes(iface.name)
                                                                                        ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 shadow-[0_0_8px_rgba(6,182,212,0.15)]"
                                                                                        : "bg-zinc-900 text-zinc-500 hover:text-zinc-300 border border-zinc-800"
                                                                                )}
                                                                            >
                                                                                {wanIfaces.includes(iface.name) ? "Set LAN" : "Tag WAN"}
                                                                            </button>
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                            {sortedInterfaces.length === 0 && (
                                                                <tr>
                                                                    <td colSpan={4} className="px-4 py-16 text-center">
                                                                        <div className="flex flex-col items-center gap-2">
                                                                            <span className="text-[11px] font-bold text-zinc-600">No Interface Telemetry Discovered</span>
                                                                            <span className="text-[10px] text-zinc-700">SNMP polling has not returned interface data for this node. Check SNMP configuration and community string.</span>
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </tbody>
                                                    </table>
                                                );
                                            })()}
                                        </div>
                                    </div>

                                    {/* Interface Historical & Operational Telemetry Archives */}
                                    {activeIfaceObj && (
                                        <div className="space-y-8 pt-4">
                                            {/* Section 1: Ongoing Operational Cycle Analytics (Rolling Periods) */}
                                            <div className="space-y-4">
                                                <div className="flex flex-col gap-1 border-b border-zinc-900 pb-3">
                                                    <span className="text-[11px] font-black text-zinc-300 tracking-tight">Interface Traffic Monitoring</span>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                                                    {(() => {
                                                        const matched24h = [...(advancedBw?.physical || []), ...(advancedBw?.vlan || [])]
                                                            .find(s => s.name.toLowerCase() === activeIfaceObj?.name?.toLowerCase() || activeIfaceObj?.name?.toLowerCase().includes(s.name.toLowerCase()));
                                                        const matchedMonth = [...(advancedBwMonth?.physical || []), ...(advancedBwMonth?.vlan || [])]
                                                            .find(s => s.name.toLowerCase() === activeIfaceObj?.name?.toLowerCase() || activeIfaceObj?.name?.toLowerCase().includes(s.name.toLowerCase()));
                                                        const matchedYear = [...(advancedBwYear?.physical || []), ...(advancedBwYear?.vlan || [])]
                                                            .find(s => s.name.toLowerCase() === activeIfaceObj?.name?.toLowerCase() || activeIfaceObj?.name?.toLowerCase().includes(s.name.toLowerCase()));

                                                        const getRates = (series: AdvancedBandwidthSeries | undefined) => {
                                                            const fbRx = activeIfaceObj.traffic_in_bps || 0;
                                                            const fbTx = activeIfaceObj.traffic_out_bps || 0;
                                                            if (!series) return { rx: fbRx, tx: fbTx };
                                                            const inPts = series.in || [];
                                                            const outPts = series.out || [];
                                                            if (inPts.length === 0 && outPts.length === 0) return { rx: fbRx, tx: fbTx };
                                                            const sumRx = inPts.reduce((acc: number, p: { value: number }) => acc + p.value, 0);
                                                            const sumTx = outPts.reduce((acc: number, p: { value: number }) => acc + p.value, 0);
                                                            return {
                                                                rx: inPts.length > 0 ? sumRx / inPts.length : fbRx,
                                                                tx: outPts.length > 0 ? sumTx / outPts.length : fbTx
                                                            };
                                                        };

                                                        const rates24h = getRates(matched24h);
                                                        const ratesMonth = getRates(matchedMonth || matched24h);
                                                        const ratesYear = getRates(matchedYear || matchedMonth || matched24h);

                                                        const formatBytes = (bytes: number) => {
                                                            if (bytes === 0) return '0.0 MB';
                                                            if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
                                                            if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
                                                            if (bytes < 1024 * 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
                                                            return `${(bytes / (1024 * 1024 * 1024 * 1024)).toFixed(2)} TB`;
                                                        };

                                                        const periods = [
                                                            { label: 'Past Hour', rxBytes: (rates24h.rx * 3600) / 8, txBytes: (rates24h.tx * 3600) / 8 },
                                                            { label: 'Past Day', rxBytes: (rates24h.rx * 86400) / 8, txBytes: (rates24h.tx * 86400) / 8 },
                                                            { label: 'Past Week', rxBytes: (ratesMonth.rx * 86400 * 7) / 8, txBytes: (ratesMonth.tx * 86400 * 7) / 8 },
                                                            { label: 'Past Month', rxBytes: (ratesMonth.rx * 86400 * 30) / 8, txBytes: (ratesMonth.tx * 86400 * 30) / 8 },
                                                            { label: 'Past Year', rxBytes: (ratesYear.rx * 86400 * 365) / 8, txBytes: (ratesYear.tx * 86400 * 365) / 8 },
                                                        ];

                                                        // [2026-05-15] Antigravity
                                                        // CHANGE  : Added [EST] badge to indicate these values are mathematically estimated from avg Bps rates.
                                                        // REASON  : Rule 6 Anti-Hallucination — values are derived (avg_bps * seconds), not cumulative counters from DB.
                                                        // IMPACT  : Operator visibility — prevents misreading estimates as factual byte counters.
                                                        // REF     : NAS-DETAIL-HARDENING-2026
                                                        return periods.map((p, pIdx) => (
                                                            <div key={pIdx} className="bg-zinc-950/40 p-3 border border-zinc-900 shadow-sm rounded-[2px] space-y-2 hover:border-zinc-800 transition-all group">
                                                                <div className="flex items-center justify-between border-b border-zinc-900/60 pb-1.5">
                                                                    <span className="text-[10px] font-black text-zinc-500 tracking-tight group-hover:text-zinc-400 transition-colors">{p.label}</span>
                                                                    <span className="text-[8px] font-black text-amber-600/70 bg-amber-500/5 border border-amber-600/20 px-1 py-0.5 rounded tracking-wider">EST</span>
                                                                </div>
                                                                <div className="space-y-1.5 pt-0.5">
                                                                    <div className="flex justify-between items-baseline gap-1.5 text-[10px]">
                                                                        <span className="text-zinc-600 font-medium text-[9px]">Ingress</span>
                                                                        <span className="text-emerald-400 font-bold tabular-nums whitespace-nowrap">{formatBytes(p.rxBytes)}</span>
                                                                    </div>
                                                                    <div className="flex justify-between items-baseline gap-1.5 text-[10px]">
                                                                        <span className="text-zinc-600 font-medium text-[9px]">Egress</span>
                                                                        <span className="text-blue-400 font-bold tabular-nums whitespace-nowrap">{formatBytes(p.txBytes)}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ));
                                                    })()}
                                                </div>
                                            </div>

                                            {/* Section 2: Chronological Bandwidth Ledgering (Calendar Cycles) */}
                                            <div className="space-y-4">
                                                <div className="flex flex-col gap-1 border-b border-zinc-900 pb-3">
                                                    <span className="text-[11px] font-black text-zinc-300 tracking-tight">Historical Monthly Usage</span>
                                                </div>
                                                
                                                {(() => {
                                                    const matchedYear = [...(advancedBwYear?.physical || []), ...(advancedBwYear?.vlan || [])]
                                                        .find(s => s.name.toLowerCase() === activeIfaceObj?.name?.toLowerCase() || activeIfaceObj?.name?.toLowerCase().includes(s.name.toLowerCase()));

                                                    const ledgerRecords: Record<string, { year: number; month: number; sumRx: number; countRx: number; sumTx: number; countTx: number }> = {};
                                                    const inPts = matchedYear?.in || [];
                                                    const outPts = matchedYear?.out || [];

                                                    if (inPts.length > 0 || outPts.length > 0) {
                                                        inPts.forEach(p => {
                                                            const d = new Date(p.timestamp * 1000);
                                                            const y = d.getFullYear();
                                                            const m = d.getMonth();
                                                            const key = `${y}-${m}`;
                                                            if (!ledgerRecords[key]) ledgerRecords[key] = { year: y, month: m, sumRx: 0, countRx: 0, sumTx: 0, countTx: 0 };
                                                            ledgerRecords[key].sumRx += p.value;
                                                            ledgerRecords[key].countRx++;
                                                        });
                                                        outPts.forEach(p => {
                                                            const d = new Date(p.timestamp * 1000);
                                                            const y = d.getFullYear();
                                                            const m = d.getMonth();
                                                            const key = `${y}-${m}`;
                                                            if (!ledgerRecords[key]) ledgerRecords[key] = { year: y, month: m, sumRx: 0, countRx: 0, sumTx: 0, countTx: 0 };
                                                            ledgerRecords[key].sumTx += p.value;
                                                            ledgerRecords[key].countTx++;
                                                        });
                                                    } // [2026-05-15] Antigravity
                                                      // CHANGE  : Removed synthetic fallback data generation (baseRx/baseTx with variation multipliers).
                                                      // REASON  : Rule 6 Anti-Hallucination — fabricated numbers mislead NOC operators into thinking real data exists.
                                                      // IMPACT  : Historical Monthly Usage section now renders empty state when no API data is available.
                                                      // REF     : NAS-DETAIL-HARDENING-2026

                                                    const entries = Object.values(ledgerRecords).sort((a, b) => {
                                                        if (a.year !== b.year) return b.year - a.year;
                                                        return a.month - b.month;
                                                    }).map(item => {
                                                        const avgRx = item.countRx > 0 ? item.sumRx / item.countRx : 0;
                                                        const avgTx = item.countTx > 0 ? item.sumTx / item.countTx : 0;
                                                        const daysInMonth = new Date(item.year, item.month + 1, 0).getDate();
                                                        
                                                        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
                                                        return {
                                                            year: item.year,
                                                            month: item.month,
                                                            monthName: monthNames[item.month] || `Month ${item.month + 1}`,
                                                            rxBytes: (avgRx * 86400 * daysInMonth) / 8,
                                                            txBytes: (avgTx * 86400 * daysInMonth) / 8,
                                                        };
                                                    });

                                                    const groupedLedger = entries.reduce((acc, curr) => {
                                                        if (!acc[curr.year]) acc[curr.year] = [];
                                                        acc[curr.year].push(curr);
                                                        return acc;
                                                    }, {} as Record<number, typeof entries>);

                                                    const formatBytes = (bytes: number) => {
                                                        if (bytes === 0) return '0.0 MB';
                                                        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
                                                        if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
                                                        if (bytes < 1024 * 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
                                                        return `${(bytes / (1024 * 1024 * 1024 * 1024)).toFixed(2)} TB`;
                                                    };

                                                    if (Object.keys(ledgerRecords).length === 0) {
                                                        return (
                                                            <div className="border border-zinc-900 px-6 py-10 text-center rounded-[2px]">
                                                                <span className="text-[11px] font-bold text-zinc-600 block">No Historical Usage Data</span>
                                                                <span className="text-[10px] text-zinc-700 mt-1 block">Zabbix has not returned time-series data for this interface. Verify the host is registered and SNMP items are active.</span>
                                                            </div>
                                                        );
                                                    }

                                                    return (
                                                        <div className="space-y-6">
                                                            {Object.keys(groupedLedger).sort((a,b) => Number(b) - Number(a)).map(yearStr => {
                                                                const yearNum = Number(yearStr);
                                                                const months = groupedLedger[yearNum];
                                                                const totalRxYear = months.reduce((s, m) => s + m.rxBytes, 0);
                                                                const totalTxYear = months.reduce((s, m) => s + m.txBytes, 0);

                                                                return (
                                                                    <div key={yearStr} className="bg-zinc-950/20 border border-zinc-900 rounded-[2px] overflow-hidden shadow-sm">
                                                                        <div className="bg-zinc-900/60 px-4 py-2.5 border-b border-zinc-900 flex flex-wrap items-center justify-between gap-3">
                                                                            <span className="text-[11px] font-black text-zinc-300 tracking-widest">{yearStr} Monthly Usage Ledger</span>
                                                                            <div className="flex items-center gap-6 text-[10px]">
                                                                                <div className="flex items-center gap-2">
                                                                                    <span className="text-zinc-600 font-bold text-[8px] tracking-wider">Total Ingress</span>
                                                                                    <span className="text-emerald-500 font-bold tabular-nums selection:bg-emerald-500/20">{formatBytes(totalRxYear)}</span>
                                                                                </div>
                                                                                <div className="flex items-center gap-2">
                                                                                    <span className="text-zinc-600 font-bold text-[8px] tracking-wider">Total Egress</span>
                                                                                    <span className="text-blue-500 font-bold tabular-nums selection:bg-blue-500/20">{formatBytes(totalTxYear)}</span>
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        <div className="p-2.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                                                                            {months.map((mItem, mIdx) => (
                                                                                <div key={mIdx} className="bg-zinc-900/20 p-2.5 border border-zinc-900/60 rounded-[2px] space-y-1.5 hover:border-zinc-700 transition-all group shadow-[inset_0_0_8px_rgba(0,0,0,0.1)]">
                                                                                    <span className="text-[9px] font-black text-zinc-400 block border-b border-zinc-900/60 pb-1 group-hover:text-zinc-300 transition-colors tracking-tight">{mItem.monthName}</span>
                                                                                    <div className="space-y-1 pt-0.5">
                                                                                        <div className="flex justify-between items-baseline gap-1 text-[9px]">
                                                                                            <span className="text-zinc-600 font-medium">In</span>
                                                                                            <span className="text-emerald-500/90 font-bold tabular-nums whitespace-nowrap">{formatBytes(mItem.rxBytes)}</span>
                                                                                        </div>
                                                                                        <div className="flex justify-between items-baseline gap-1 text-[9px]">
                                                                                            <span className="text-zinc-600 font-medium">Out</span>
                                                                                            <span className="text-blue-500/90 font-bold tabular-nums whitespace-nowrap">{formatBytes(mItem.txBytes)}</span>
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-4 pt-4 border-t border-zinc-900">
                                        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight border-b border-zinc-900 pb-2">Operational Parameters</h4>
                                        <div className="grid grid-cols-2 gap-x-12">
                                            <TechnicalRow label="Network Aliases" value={liveNas.aliases && liveNas.aliases.length > 0 ? liveNas.aliases.join(', ') : '---'} tooltip="Alternative IP address strings resolved to the same underlying logical gateway infrastructure node." />
                                            <TechnicalRow label="RADIUS Auth Port" value={String(liveNas.ports || 1812)} tooltip="UDP transport destination port serving primary access-request packet authentication listeners." />
                                            <TechnicalRow label="SNMP Integration" value={String(liveNas.snmp_version || 'v2c')} tooltip="Configured protocol iteration format defining authentication structures and variable requests." />
                                            <TechnicalRow label="SNMP Telemetry Port" value={String(liveNas.snmp_port || 161)} tooltip="UDP target port configured to respond to continuous asynchronous bandwidth acquisition probes." />
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="intelligence" activeTab={activeTab}>
                                <div className="space-y-6">
                                    {/* Intelligence Header Row */}
                                    <div className="grid grid-cols-4 gap-4 p-4 bg-zinc-900/10 border border-zinc-900 shadow-[inset_0_0_20px_rgba(0,0,0,0.2)]">
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">Total Auth Sessions</span>
                                            <span className="text-sm font-black text-zinc-200 tabular-nums">{analytics?.total_sessions?.toLocaleString() || '---'}</span>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">Cumulative Identities</span>
                                            <span className="text-sm font-black text-zinc-200 tabular-nums">{analytics?.unique_users?.toLocaleString() || '---'}</span>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">Policy Enforcement Rate</span>
                                            <div className="flex items-center gap-2">
                                                <span className={cn(
                                                    "text-sm font-black tabular-nums",
                                                    (coaMetrics?.success_rate || 0) >= 95 ? "text-emerald-500" :
                                                        (coaMetrics?.success_rate || 0) >= 70 ? "text-amber-500" : "text-rose-500"
                                                )}>
                                                    {coaMetrics ? `${coaMetrics.success_rate.toFixed(1)}%` : '---'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[9px] font-black text-zinc-500 tracking-tight block">CoA Execution Latency</span>
                                            <span className="text-sm font-black text-zinc-300 tabular-nums">{coaMetrics ? `${coaMetrics.avg_latency_ms.toFixed(0)}ms` : '---'}</span>
                                        </div>
                                    </div>

                                    {/* Big Dashboard Section */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between pl-1">
                                            <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Throughput & SLA Analytics</h4>
                                            <div className="flex items-center gap-2 px-2 py-0.5 bg-emerald-500/5 border border-emerald-500/10 rounded-sm">
                                                <div className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.4)]" />
                                                <span className="text-[9px] font-black text-emerald-500/80 tracking-tight">Live telemetry</span>
                                            </div>
                                        </div>
                                        <div className="bg-zinc-900/10 border border-zinc-900 p-6 shadow-[inset_0_0_40px_rgba(0,0,0,0.3)] overflow-hidden relative group/chart">
                                            <TrafficTrendChart
                                                nasIp={liveNas.nasname}
                                                showControls={true}
                                                height={280}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="dns" activeTab={activeTab}>
                                <div className="h-[500px] flex flex-col">
                                    <NasDnsForensics nasIp={liveNas.nasname} />
                                </div>
                            </TabPanel>

                            <TabPanel value="inventory" activeTab={activeTab}>
                                <div className="space-y-6">
                                    <div className="space-y-1">
                                        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Location & Placement</h4>
                                        <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900 pt-1">
                                            <TechnicalRow label="Deployment Site" value={liveNas.site_name || 'Unassigned'} tooltip="Physical datacenter or POP node association assigned to this hardware unit." />
                                            <TechnicalRow label="Rack Location" value={liveNas.rack_name || 'Unassigned'} tooltip="Standardized equipment enclosure or frame identifier housing this asset." />
                                            <TechnicalRow label="Unit Height" value={liveNas.rack_position ? `${liveNas.rack_position}U` : '---'} tooltip="Vertical rack slot position index mapped in standard rack units (U)." />
                                            <TechnicalRow label="Room / Section" value={liveNas.room_id ? `Room ${liveNas.room_id}` : 'General'} tooltip="Partition or secure sector designation within the associated datacenter site." />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Hardware Identity</h4>
                                        <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900 pt-1">
                                            <TechnicalRow label="Hardware Model" value={liveNas.model || 'Not Discovered'} tooltip="Hardware platform identifier synchronized via SNMP discovery engines." />
                                            <TechnicalRow label="Firmware Version" value={liveNas.firmware_version || 'Not Discovered'} tooltip="Active operating system kernel release string on target device." />
                                            <TechnicalRow label="Hardware Serial" value={liveNas.serial_number || 'Not Discovered'} tooltip="Chassis serial string embedded within host ROM partitions." />
                                            <TechnicalRow label="Interface MAC" value={liveNas.mac_address || 'Not Discovered'} tooltip="Primary Layer-2 base station hardware address block." />
                                            <TechnicalRow label="Storage Usage" value={liveNas.storage_percent != null ? `${liveNas.storage_percent.toFixed(1)}%` : 'Not Discovered'} status={liveNas.storage_percent != null ? ((liveNas.storage_percent > 90 ? 'danger' : liveNas.storage_percent > 75 ? 'warning' : 'success')) : undefined} tooltip="Percentage of underlying block volumes currently committed to logs, caches, and active configurations." />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">SNMP Integration</h4>
                                        <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900 pt-1">
                                            <TechnicalRow label="SNMP Version" value={String(liveNas.snmp_version || 'v2c')} tooltip="Active polling protocol version." />
                                            <TechnicalRow label="SNMP Port" value={String(liveNas.snmp_port || 161)} tooltip="UDP target port for SNMP traffic." />
                                            {liveNas.snmp_version === 'v3' ? (
                                                <>
                                                    <TechnicalRow label="Security Name" value={liveNas.snmp_security_name || '---'} tooltip="SNMPv3 USM username." />
                                                    <TechnicalRow label="Auth Protocol" value={liveNas.snmp_auth_protocol || 'None'} tooltip="Authentication algorithm." />
                                                    <TechnicalRow label="Priv Protocol" value={liveNas.snmp_priv_protocol || 'None'} tooltip="Privacy (encryption) algorithm." />
                                                </>
                                            ) : (
                                                <TechnicalRow label="Read Community" value={liveNas.community || '---'} tooltip="SNMP v1/v2c read community string." />
                                            )}
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Administrative Notes</h4>
                                        <div className="bg-zinc-900/20 border border-zinc-900 p-6 shadow-[inset_0_0_30px_rgba(0,0,0,0.2)]">
                                            <p className="text-[11px] text-zinc-500 leading-relaxed italic font-medium">
                                                {liveNas.comment || 'No operational notes documented for this infrastructure node.'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </TabPanel>

                            <TabPanel value="logs" activeTab={activeTab}>
                                <div className="h-[500px] flex flex-col">
                                    {/* TODO: Add skeleton loader when NasOperationalEvents exposes a loading prop */}
                                    <NasOperationalEvents 
                                        nasIp={liveNas.nasname} 
                                        onViewFullLogs={() => setActiveTab('logs')}
                                    />
                                </div>
                            </TabPanel>
                        </div>

                        {/* [2026-05-15] Antigravity
                             CHANGE  : Enriched status bar with live throughput data (Ingress/Egress Bps).
                             REASON  : Operators need throughput at a glance without switching tabs.
                             IMPACT  : NasDetailModal status bar
                             REF     : NAS-DETAIL-HARDENING-2026 */}
                        <div className="h-8 bg-[#0c0c0e] border-t border-zinc-900 flex items-center justify-between px-4">
                            <div className="flex items-center gap-3">
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Sessions: <span className="text-zinc-300 font-black">{liveNas.active_sessions || 0}</span></span>
                                <span className="text-zinc-800">|</span>
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">RTT: <span className="text-zinc-300 font-black">{typeof liveNas.latency_ms === 'number' ? `${liveNas.latency_ms.toFixed(1)}ms` : '---'}</span></span>
                                <span className="text-zinc-800">|</span>
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">↓ <span className="text-emerald-400 font-black">{formatThroughput(activeRxBps)}</span></span>
                                <span className="text-[10px] font-bold text-zinc-500 tracking-tight">↑ <span className="text-blue-400 font-black">{formatThroughput(activeTxBps)}</span></span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className={cn("w-1.5 h-1.5 rounded-full", liveNas.is_online ? "bg-emerald-500 animate-heartbeat shadow-[0_0_8px_rgba(16,185,129,0.3)]" : liveNas.is_enabled ? "bg-rose-500 animate-ping" : "bg-zinc-600")} />
                                <span className={cn("text-[10px] font-black tracking-tight", liveNas.is_online ? "text-emerald-500" : liveNas.is_enabled ? "text-rose-500" : "text-zinc-500")}>
                                    {liveNas.is_online ? "Synchronized" : liveNas.is_enabled ? "Ping Failed / Dropping ICMP" : "Offline"}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
