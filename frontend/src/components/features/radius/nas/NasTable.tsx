// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replaced loose NAS SLA table types with explicit response/period contracts.
// REASON  : Preserve per-row SLA rendering while satisfying zero-warning TypeScript/ESLint standards.
// IMPACT  : NasTable SLA column typing and unused aggregate SLA prop removal.
// REF     : NAS-SLA-TYPE-SAFETY-2026-07-05

// [2026-05-24] Antigravity
// CHANGE  : Merged Telemetry and Status columns into a single "Status & Telemetry" column, separated tooltips per badge, and fixed layout wrapping.
// REASON  : User wanted individual tooltips on each sub-badge, and preventing telemetry badges wrapping to ensure a neat NOC table grid.
// IMPACT  : NAS table column width, layout wrap prevention, and badge-specific tooltips.
// REF     : none

// [2026-05-17] engineer@sistem.id
// CHANGE  : Configured accessorKey and enabled sortable: true across all main workspace columns.
// REASON  : Satisfy user request ("pada tabel tbmaah asc/desc") to restore ASC/DESC network sorting capability.
// IMPACT  : NAS Inventory table interactivity.
// REF     : INVENTORY-SORTING-OVERHAUL

// [2026-05-17] engineer@sistem.id
// CHANGE  : Replaced Traffic (In/Out) with Traffic (Ingress / Egress) and Rx/Tx with Ingress/Egress labels.
// REASON  : Satisfy user request ("in out atu rx/tx ganti jadi ingres. egress") to align with industry standard network terminology.
// IMPACT  : NAS Inventory table traffic column naming.
// REF     : METRICS-INGRESS-EGRESS

// [2026-05-17] engineer@sistem.id
// CHANGE  : Enabled 10-row constant grid layout under empty states by raising minRows to 10.
// REASON  : Satisfy user request ("pastikan ada row 10 gitu, kalau emang gak ada data jadi berasa harus ngisi gitu") to incentivize data synchronization.
// IMPACT  : NAS Inventory table layout.
// REF     : NOC-GRID-MINROWS-10

// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of empty action buttons and pagination select wrapper from rounded-sm to rounded.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS Inventory table empty states, footer controls.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-09] Antigravity
// CHANGE  : Overhauled NasTable for maximum operational density (WinBox 4.0 style)
// REASON  : Implement infrastructure-grade table density and semantic status visualization
// IMPACT  : NAS Inventory table
// REF     : NOC-OPERATIONAL-REDSIGN

// [2026-05-25] Codex
// CHANGE  : Reduced repeated site lookups, tightened table action affordances, and shortened verbose telemetry copy.
// REASON  : Improve scan speed and remove incidental render work in the highest-density NAS table.
// IMPACT  : NasTable rendering, row actions, and empty-state focus behavior.
// REF     : NAS-TABLE-ENTERPRISE-PASS-2026-05-25

"use client";

import React, { useMemo, useEffect, useRef, useState } from 'react';
import { DataTable, type Column } from '@/components/ui/DataTable';
import {
    Edit,
    TrashCan as Trash,
    Launch as ExternalLink,
    ChevronLeft,
    ChevronRight,
    Filter,
    BareMetalServer,
    Activity
} from '@carbon/icons-react';
import { cn, formatMacAddress } from '@/lib/utils';
import { apiPost } from '@/lib/api-client';
import { useToast } from '@/context/ToastContext';
import type { NasSlaPeriodSummary, NasSlaResponse } from '@/types';
import type { NasRow } from '../nas-inventory.types';
import {
    formatUptime,
    deriveSlaBadge
} from './nas-inventory.utils';

// [2026-05-19] engineer@sistem.id
// CHANGE  : Added onRefresh to NasTableProps and integrated useToast/apiPost for active loopback testing.
// REASON  : Satisfy user requirements for an dynamic, interactive NOC status view with on-demand zero-user active link validation.
// IMPACT  : NAS operational view.
// REF     : none
// [2026-05-21] Codex
// CHANGE  : Add compact protocol health badges for NAS telemetry channels.
// REASON  : Operators need SNMP/flow/DNS/RADIUS state without per-row drilldowns.
// IMPACT  : NAS table density and telemetry scanability.
// REF     : NAS-RUST-TELEMETRY-CONTRACT
type NasTelemetryBadgeState = 'healthy' | 'degraded' | 'stale' | 'inactive' | 'unknown';

function NasTelemetryBadge({ label, state, title }: { label: string; state: NasTelemetryBadgeState; title: string }) {
    return (
        <span
            title={title}
            className={cn(
                'px-1.5 py-0.5 text-[8px] font-black tracking-tight border rounded-[2px] whitespace-nowrap',
                state === 'healthy' && 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
                state === 'degraded' && 'text-amber-400 border-amber-500/30 bg-amber-500/10',
                state === 'stale' && 'text-sky-400 border-sky-500/25 bg-sky-500/10',
                state === 'inactive' && 'text-zinc-500 border-zinc-700/40 bg-zinc-800/30',
                state === 'unknown' && 'text-rose-400 border-rose-500/25 bg-rose-500/10',
            )}
        >
            {label}
        </span>
    );
}

interface NasTableProps {
    data: NasRow[];
    sites: { id: number; name: string; code: string }[];
    onEdit: (nas: NasRow) => void;
    onDelete: (nas: NasRow) => void;
    onAnalytics: (nas: NasRow) => void;
    loading: boolean;
    selectedNas?: NasRow[];
    onSelectionChange?: (selected: NasRow[]) => void;
    hidePagination?: boolean;
    footer?: React.ReactNode;
    onAddNas?: () => void;
    hasActiveFilters?: boolean;
    onClearFilters?: () => void;
    onRefresh?: () => void;
    nasSlaMap?: Map<number, NasSlaResponse>;
}

export function NasTable({
    data,
    sites,
    onEdit,
    onDelete,
    onAnalytics,
    loading,
    selectedNas = [],
    onSelectionChange = () => { },
    hidePagination = false,
    footer: _footer,
    onAddNas,
    hasActiveFilters,
    onClearFilters,
    onRefresh,
    nasSlaMap = new Map()
}: NasTableProps): React.ReactElement {



    const { showSuccess, showError } = useToast();
    const [probingNasId, setProbingNasId] = useState<number | null>(null);
    const siteNameById = useMemo(() => {
        return new Map(sites.map((site) => [site.id, site.name] as const));
    }, [sites]);
    // [2026-05-26] Codex
    // CHANGE  : Precompute WAN-aware traffic values outside table cell renderers.
    // REASON  : High-density NAS tables should avoid repeated interface reductions per render/cell.
    // IMPACT  : NasTable render cost and traffic column consistency.
    // REF     : NAS-RUST-SNMP-STABILITY
    const rowTrafficById = useMemo(() => {
        const values = new Map<number, { ingress: number; egress: number; wanAggregated: boolean }>();
        data.forEach((n) => {
            const interfaceInfo = n.interface_info as Record<string, unknown> | undefined;
            const wanList = Array.isArray(interfaceInfo?.wan_interfaces)
                ? (interfaceInfo.wan_interfaces as string[])
                : [];
            let ingress = n.traffic_in_bps || 0;
            let egress = n.traffic_out_bps || 0;
            let wanAggregated = false;

            if (wanList.length > 0 && Array.isArray(n.interfaces)) {
                const filteredIfaces = n.interfaces.filter((iface) => iface && wanList.includes(iface.name));
                if (filteredIfaces.length > 0) {
                    ingress = filteredIfaces.reduce((acc, iface) => acc + (iface.traffic_in_bps || 0), 0);
                    egress = filteredIfaces.reduce((acc, iface) => acc + (iface.traffic_out_bps || 0), 0);
                    wanAggregated = true;
                }
            }

            values.set(n.id, { ingress, egress, wanAggregated });
        });
        return values;
    }, [data]);

    const handleProbeRadius = async (n: NasRow) => {
        if (probingNasId !== null) return;
        setProbingNasId(n.id);
        try {
            const res = await apiPost<{ is_active: boolean; message: string }>(`/radius/nas/${n.id}/probe-radius`, {});
            if (res.is_active) {
                showSuccess(res.message);
                if (onRefresh) {
                    onRefresh();
                }
            } else {
                showError(res.message);
            }
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Failed to trigger active RADIUS probe.';
            showError(message);
        } finally {
            setProbingNasId(null);
        }
    };

    const clearBtnRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (data.length === 0 && hasActiveFilters) {
            // Focus the Clear Filters CTA for keyboard users
            clearBtnRef.current?.focus();
        }
    }, [data.length, hasActiveFilters]);

    const columns: Column<NasRow>[] = useMemo(() => [
        {
            header: 'Identity',
            accessorKey: 'shortname',
            sortable: true,
            size: 320,
            className: 'w-full',
            // [2026-06-01] Codex
            // CHANGE  : Polished the NAS identity cell with clearer name/IP hierarchy and a more readable hover target.
            // REASON  : Identity is the primary scan target in the NAS table and needs stronger contrast without changing table density.
            // IMPACT  : NAS table identity column only.
            // REF     : none
            cell: (n) => (
                <button
                    type="button"
                    onClick={() => onAnalytics(n)}
                    title={`Open analytics for ${n.shortname || n.nasname}`}
                    className="group/id flex w-full min-w-0 items-center gap-2 rounded-[2px] py-1.5 text-left outline-none transition-colors hover:bg-white/[0.02] focus-visible:ring-2 focus-visible:ring-blue-500/40"
                >
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-[12.5px] font-semibold tracking-tight text-zinc-50 transition-colors group-hover/id:text-blue-300" title={n.shortname || n.nasname}>
                            {n.shortname || n.nasname}
                        </span>
                        <span className="truncate text-[10px] font-medium tabular-nums leading-none text-zinc-500">
                            {n.nasname}
                        </span>
                    </div>
                    <ExternalLink size={10} className="mt-0.5 shrink-0 opacity-0 transition-opacity text-blue-400 group-hover/id:opacity-70" />
                </button>
            )
        },
        {
            header: 'Device Info',
            accessorKey: 'vendor',
            sortable: true,
            size: 220,
            cell: (n) => (
                <div className="flex flex-col">
                    <span className="text-zinc-400 font-medium tabular-nums text-[11px] whitespace-nowrap">
                        {n.vendor || n.type || 'Generic'} {n.model ? `/ ${n.model}` : ''}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-medium tabular-nums whitespace-nowrap">
                        MAC: {formatMacAddress(n.management_mac)}
                    </span>
                </div>
            )
        },
        {
            header: 'Connectivity',
            accessorKey: 'nasname',
            sortable: true,
            size: 210,
            cell: (n) => (
                <div className="flex flex-col">
                    <span className="text-zinc-300 font-medium tabular-nums text-[11px] whitespace-nowrap">
                        Port: {n.ports || 1812} / SNMP: {n.snmp_version?.startsWith('v') ? n.snmp_version : `v${n.snmp_version || '2c'}`}
                    </span>
                    <span className="text-[10px] text-zinc-400 font-medium whitespace-nowrap">
                        {n.site_id ? siteNameById.get(n.site_id) || 'Default Site' : 'Default Site'}
                    </span>
                </div>
            )
        },
        {
            header: 'Uptime',
            accessorKey: 'uptime_seconds',
            sortable: true,
            size: 130,
            cell: (n) => (
                <div className="flex flex-col justify-center min-h-[32px]">
                    {/* [2026-05-24] Antigravity
                        CHANGE  : Simplified uptime cell to hide raw seconds and display human-readable format or 'no telemetry'
                        REASON  : Clean up table UI and remove redundant raw seconds sub-label per user request.
                        IMPACT  : NasTable.tsx column definitions
                        REF     : none */}
                    <span className="text-zinc-100 font-semibold tabular-nums text-[11px] whitespace-nowrap">
                        {n.uptime_seconds ? formatUptime(n.uptime_seconds) : 'no telemetry'}
                    </span>
                </div>
            )
        },
        {
            header: 'Status & Telemetry',
            accessorKey: 'is_online',
            sortable: true,
            size: 220,
            cell: (n) => {
                // [2026-05-24] Antigravity
                // CHANGE  : Merged Telemetry and Status columns to remove information redundancy and optimize NOC workspace density.
                // REASON  : Stacking the logical Status badge on top and the individual Telemetry channel badges (SNMP/FLOW/DNS/RAD) directly below provides a clear, cohesive hierarchical relationship while saving significant screen real-estate.
                // IMPACT  : NAS table layout column optimization.
                // REF     : none

                let label = 'Online';
                let bg = 'bg-emerald-500/10';
                let color = 'text-emerald-400';
                let dotColor = 'bg-emerald-400';
                let tooltip = 'Operational: ping, SNMP, and RADIUS are healthy.';
                let animateDot = false;
                // [2026-05-26] Codex
                // CHANGE  : Use normalized backend SNMP channel before legacy boolean fallback.
                // REASON  : Rust poller now provides explicit stale/timeout/no-sample states for table badges.
                // IMPACT  : NAS status label accuracy and SNMP troubleshooting tooltips.
                // REF     : NAS-RUST-SNMP-STABILITY
                const channels = n.telemetry_channels;
                const snmpChannel = channels?.snmp;
                const snmpState = snmpChannel?.state || (n.is_snmp_active ? 'healthy' : 'inactive');

                if (!n.is_enabled) {
                    label = 'Disabled';
                    bg = 'bg-zinc-900';
                    color = 'text-zinc-500';
                    dotColor = 'bg-zinc-600';
                    tooltip = 'Administratively disabled.';

                } else if (!n.is_online) {
                    label = 'Offline';
                    bg = 'bg-rose-500/10';
                    color = 'text-rose-400';
                    dotColor = 'bg-rose-400';
                    animateDot = true;
                    const secretNote = !n.has_secret ? ' Shared RADIUS secret is also missing.' : '';
                    tooltip = `No ICMP response.${secretNote}`;

                } else if (snmpState !== 'healthy') {
                    label = snmpState === 'stale' ? 'SNMP Stale' : snmpState === 'degraded' ? 'SNMP Degraded' : 'SNMP Timeout';
                    bg = 'bg-amber-500/10';
                    color = 'text-amber-400';
                    dotColor = 'bg-amber-400';
                    animateDot = true;
                    const snmpVer = n.snmp_version?.toUpperCase() || 'v2c';
                    const snmpPort = n.snmp_port || 161;
                    const reason = snmpChannel?.reason || 'snmp_poll_inactive';
                    const lastSeen = snmpChannel?.last_seen ? ` Last sample: ${snmpChannel.last_seen}.` : '';
                    if (n.snmp_version === 'v3') {
                        const secName = n.snmp_security_name || '(none)';
                        tooltip = `SNMP ${snmpVer} ${snmpState}. Reason: ${reason}. Security name ${secName}. Port ${snmpPort}.${lastSeen}`;
                    } else {
                        const community = n.community ? 'configured' : 'empty';
                        tooltip = `SNMP ${snmpVer} ${snmpState}. Reason: ${reason}. Community ${community}. Port ${snmpPort}.${lastSeen}`;
                    }

                } else if (!n.is_radius_active) {
                    const sessions = n.active_sessions ?? 0;
                    const hasSeen = !!n.last_radius_seen;
                    const hasSecret = n.has_secret;
                    const lastSeenStr = hasSeen
                        ? new Date(n.last_radius_seen!).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })
                        : null;

                    if (sessions > 0) {
                        label = 'RADIUS Silent';
                        bg = 'bg-orange-500/10';
                        color = 'text-orange-400';
                        dotColor = 'bg-orange-400';
                        animateDot = true;
                        if (!hasSecret) {
                            tooltip = `RADIUS traffic missing. ${sessions} active session(s). Shared secret not set.`;
                        } else {
                            tooltip = `RADIUS traffic missing. ${sessions} active session(s). Check secret and ports.`;
                        }
                    } else if (hasSeen) {
                        label = 'RADIUS Idle';
                        bg = 'bg-zinc-900';
                        color = 'text-zinc-400';
                        dotColor = 'bg-zinc-500';
                        animateDot = false;
                        tooltip = `Healthy and idle. Last RADIUS activity: ${lastSeenStr}.`;
                    } else {
                        label = 'Not Seen';
                        bg = 'bg-zinc-900';
                        color = 'text-zinc-500';
                        dotColor = 'bg-zinc-600';
                        animateDot = false;
                        if (!hasSecret) {
                            tooltip = 'No RADIUS traffic yet. Shared secret not set.';
                        } else {
                            tooltip = 'No RADIUS traffic yet.';
                        }
                    }
                }

                // ── LAYERED BORDER STATUS (Ping/SNMP Infrastructure Health) ───
                let borderColor = 'border-emerald-500/30';
                if (!n.is_enabled) {
                    borderColor = 'border-zinc-800';
                } else {
                    const isPingHigh = typeof n.latency_ms === 'number' && n.latency_ms > 100;
                    const isLossHigh = typeof n.packet_loss === 'number' && n.packet_loss > 10;
                    const isPingFailed = !n.is_online;

                    if (isPingFailed || isPingHigh || isLossHigh) {
                        borderColor = 'border-rose-500/80 border-2';
                        tooltip = `Infrastructure Issue: ${tooltip}`;
                    } else if (!n.is_snmp_active) {
                        borderColor = 'border-amber-500/80 border-2';
                        tooltip = `Telemetry Issue: ${tooltip}`;
                    } else {
                        tooltip = `Healthy Infrastructure: ${tooltip}`;
                    }
                }

                
                // Determine ICMP Reachability state from the canonical channel first.
                const isPingFailed = !n.is_online;
                const isPingHigh = typeof n.latency_ms === 'number' && n.latency_ms > 100;
                const icmpChannelState = channels?.icmp?.state;
                // [2026-06-29] Kiro
                // CHANGE  : Honor the 'stale' ICMP channel state instead of silently defaulting to 'healthy'.
                // REASON  : The backend marks ICMP 'stale' when the last ping sample is older than the freshness
                //           window (2 min, _activity_channel). The previous derivation omitted 'stale' from the
                //           accepted channel states, so a stale-but-online device fell through to the default
                //           'healthy' and rendered a green ICMP badge that contradicted the CURRENT REACHABILITY
                //           KPI (which counts stale ICMP as unknown). Mapping 'stale' through makes them agree.
                // IMPACT  : NAS table ICMP badge accuracy vs. reachability summary card.
                // REF     : backend/app/domains/radius/services/nas_service.py:_activity_channel
                let icmpState: 'healthy' | 'degraded' | 'stale' | 'inactive' | 'unknown' = 'healthy';
                if (!n.is_enabled) icmpState = 'inactive';
                else if (icmpChannelState === 'healthy' || icmpChannelState === 'degraded' || icmpChannelState === 'stale' || icmpChannelState === 'inactive' || icmpChannelState === 'unknown') icmpState = icmpChannelState;
                else if (isPingFailed) icmpState = 'unknown';
                else if (isPingHigh) icmpState = 'degraded';

                const pingLatencyStr = typeof n.latency_ms === 'number' ? `${n.latency_ms.toFixed(3)} ms` : 'N/A';
                const packetLossStr = typeof n.packet_loss === 'number' ? `${n.packet_loss}%` : 'No Data';

                const rows = [
                    [
                        'ICMP',
                        icmpState,
                        `ICMP Reachability Check: ${icmpState === 'healthy' ? 'ONLINE' : icmpState === 'degraded' ? 'LATENCY ALERT' : icmpState === 'stale' ? 'STALE (no recent ping)' : icmpState === 'unknown' ? 'HOST UNREACHABLE' : 'DISABLED'} | Latency: ${pingLatencyStr} | Packet Loss: ${packetLossStr}${channels?.icmp?.last_seen ? ` | Last Seen: ${channels.icmp.last_seen}` : ''}${channels?.icmp?.reason ? ` | Reason: ${channels.icmp.reason}` : ''}`
                    ],
                    [
                        'SNMP',
                        channels?.snmp?.state || (n.is_snmp_active ? 'healthy' : 'inactive'),
                        `SNMP Query Poller: ${channels?.snmp?.state ? channels.snmp.state.toUpperCase() : (n.is_snmp_active ? 'HEALTHY' : 'TIMEOUT')} | Fetching system metrics and interface states.${channels?.snmp?.last_seen ? ` | Last Seen: ${channels.snmp.last_seen}` : ''}`
                    ],
                    [
                        'FLOW',
                        channels?.flow?.state || 'inactive',
                        `NetFlow Traffic Engine: ${channels?.flow?.state ? channels.flow.state.toUpperCase() : 'INACTIVE'} | Capturing aggregate flow telemetry and traffic attribution.${channels?.flow?.last_seen ? ` | Last Seen: ${channels.flow.last_seen}` : ''}`
                    ],
                    [
                        'DNS',
                        channels?.dns?.state || 'inactive',
                        `DNS Traffic Telemetry: ${channels?.dns?.state ? channels.dns.state.toUpperCase() : 'INACTIVE'} | Processing client DNS queries.${channels?.dns?.last_seen ? ` | Last Seen: ${channels.dns.last_seen}` : ''}`
                    ],
                    [
                        'RAD',
                        channels?.radius?.state || (n.is_radius_active ? 'healthy' : 'inactive'),
                        `RADIUS AAA Engine: ${channels?.radius?.state ? channels.radius.state.toUpperCase() : (n.is_radius_active ? 'HEALTHY' : 'IDLE')} | Handling user authentication and accounting sessions.${n.last_radius_seen ? ` | Last Active: ${new Date(n.last_radius_seen).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })}` : ''}`
                    ],
                ] as const;

                return (
                    <div className="flex flex-col gap-1.5 py-1 select-none">
                        <div className="flex justify-start">
                            <div className={cn(
                                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-semibold border cursor-help whitespace-nowrap",
                                bg, color, borderColor
                            )} title={tooltip}>
                                <div className={cn(
                                    "w-1.5 h-1.5 rounded-full shrink-0",
                                    dotColor,
                                    animateDot && "animate-pulse"
                                )} />
                                {label}
                            </div>
                        </div>
                        <div className="flex items-center gap-1">
                            {rows.map(([lbl, state, badgeTitle]) => (
                                <NasTelemetryBadge
                                    key={lbl}
                                    label={lbl}
                                    state={state}
                                    title={badgeTitle}
                                />
                            ))}
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Sessions',
            accessorKey: 'active_sessions',
            sortable: true,
            align: 'center',
            size: 100,
            cell: (n) => {
                const sessions = n.active_sessions ?? 0;
                const isHigh = sessions > 800;
                return (
                    <div className="flex flex-col items-center gap-1">
                        <span className={cn(
                            "font-bold tabular-nums text-[12px] leading-none",
                            !n.is_enabled ? "text-zinc-600 font-medium" : isHigh ? "text-amber-400" : "text-blue-400"
                        )}>
                            {!n.is_enabled ? '--' : sessions.toLocaleString('en-US')}
                        </span>
                        <div className="h-1 w-12 bg-zinc-800 rounded-full overflow-hidden">
                            <div
                                className={cn("h-full transition-all duration-500", !n.is_enabled ? "bg-zinc-800" : isHigh ? "bg-amber-500/60" : "bg-blue-500/60")}
                                style={{ width: `${!n.is_enabled ? 0 : Math.min(100, (sessions / 1000) * 100)}%` }}
                            />
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Traffic (Ingress / Egress)',
            accessorKey: 'traffic_in_bps',
            sortable: true,
            align: 'center',
            size: 175,
            cell: (n) => {
                const formatBandwidth = (bps: number) => {
                    if (!n.is_enabled) return '--';
                    const mbps = bps / 1000000;
                    return mbps >= 1000
                        ? `${(mbps / 1000).toFixed(2)} Gbps`
                        : `${mbps.toFixed(1)} Mbps`;
                };

                const traffic = rowTrafficById.get(n.id) || { ingress: n.traffic_in_bps || 0, egress: n.traffic_out_bps || 0, wanAggregated: false };
                const rxBps = traffic.ingress;
                const txBps = traffic.egress;
                const isWanAggregated = traffic.wanAggregated;

                return (
                    <div className="flex items-center gap-2 tabular-nums text-[11px] font-black justify-center">
                        {isWanAggregated && (
                            <span className="text-[8px] font-bold text-cyan-400 px-1 py-0.5 bg-cyan-950/60 border border-cyan-800/40 rounded tracking-tighter" title="Sum of tagged WAN uplink interfaces">
                                WAN
                            </span>
                        )}
                        <div className="flex items-center gap-3">
                            <div className="flex flex-col items-end">
                                <span className="text-zinc-300 text-[8px] font-black tracking-tight opacity-50">Ingress</span>
                                <span className={cn("leading-none whitespace-nowrap", !n.is_enabled ? "text-zinc-600 font-medium" : "text-emerald-400")}>{formatBandwidth(rxBps)}</span>
                            </div>
                            <div className="flex flex-col items-end">
                                <span className="text-zinc-300 text-[8px] font-black tracking-tight opacity-50">Egress</span>
                                <span className={cn("leading-none whitespace-nowrap", !n.is_enabled ? "text-zinc-600 font-medium" : "text-blue-400")}>{formatBandwidth(txBps)}</span>
                            </div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Latency',
            accessorKey: 'latency_ms',
            sortable: true,
            align: 'center',
            size: 130,
            cell: (n) => {
                const lat = typeof n.latency_ms === 'number' ? n.latency_ms : 0;
                const hasLat = typeof n.latency_ms === 'number' && n.is_enabled;
                return (
                    <span className={cn(
                        "font-black tabular-nums text-[12px] whitespace-nowrap",
                        !n.is_enabled ? 'text-zinc-500' : lat > 100 ? 'text-rose-400' : lat > 50 ? 'text-amber-400' : 'text-emerald-400'
                    )}>
                        {hasLat ? `${lat.toFixed(3)} ms` : '--'}
                    </span>
                );
            }
        },
        {
            header: 'CPU / Temp',
            accessorKey: 'cpu_percent',
            sortable: true,
            align: 'center',
            size: 110,
            cell: (n) => {
                const cpu = typeof n.cpu_percent === 'number' ? n.cpu_percent : null;
                const temp = typeof n.cpu_temperature === 'number' ? n.cpu_temperature : null;
                
                return (
                    <div className="flex flex-col items-center gap-0.5 whitespace-nowrap">
                        <span className={cn(
                            "font-bold tabular-nums text-[12px] leading-none",
                            cpu === null ? "text-zinc-600 font-medium" : cpu > 80 ? "text-rose-400 animate-pulse" : cpu > 50 ? "text-amber-400" : "text-zinc-100"
                        )}>
                            {cpu !== null ? `${cpu.toFixed(1)}%` : '--'}
                        </span>
                        <span className={cn(
                            "text-[10px] tabular-nums font-semibold leading-none mt-0.5",
                            temp === null ? "text-zinc-700" : temp > 75 ? "text-rose-400 font-bold" : temp > 55 ? "text-amber-400 font-semibold" : "text-zinc-500"
                        )}>
                            {temp !== null ? `${temp.toFixed(1)}°C` : '--'}
                        </span>
                    </div>
                );
            }
        },
        {
            header: 'Outage / SLA',
            id: 'outage_sla',
            size: 180,
            cell: (n) => {
                // [2026-07-04] OpenCode
                // CHANGE  : Read per-NAS SLA from nasSlaMap instead of the aggregate summary.
                // REASON  : The aggregate summary applies the same uptime to every row.
                // IMPACT  : Each row now shows its own 24h uptime and SLA badge.
                // REF     : NAS-PER-ROW-SLA-FIX
                const slaData = nasSlaMap.get(n.id);
                const period24h = slaData?.periods?.find((p: NasSlaPeriodSummary) => p.period_label === '24h');
                const uptime24h = period24h?.uptime_percentage ?? null;
                const slaTarget = slaData?.sla_target_pct ?? 99.9;
                const slaBadge = deriveSlaBadge(uptime24h, slaTarget);
                return (
                    <div className="flex items-center gap-2 min-h-[32px]">
                        <span className={cn(
                            "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border",
                            slaBadge.color === 'success' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                            slaBadge.color === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                            slaBadge.color === 'danger' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                            'bg-zinc-800/40 text-zinc-500 border-zinc-800/20'
                        )}>
                            {slaBadge.label}
                        </span>
                        <span className="text-[10px] font-bold tabular-nums text-zinc-600">
                            {uptime24h !== null ? `${uptime24h.toFixed(2)}% 24h` : '---'}
                        </span>
                    </div>
                );
            }
        }
    ], [siteNameById, onAnalytics, rowTrafficById, nasSlaMap]);

    return (
        <div className="relative bg-[#0c0c0e]">

            <DataTable<NasRow>
                data={data}
                columns={columns}
                loading={loading}
                actions={(n: NasRow) => (
                    <div className="flex items-center justify-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200">
                        <button
                            type="button"
                            onClick={() => handleProbeRadius(n)}
                            disabled={probingNasId === n.id}
                            title="Active Bidirectional RADIUS Probe (UDP 3799 Loopback)"
                            aria-label={`Probe RADIUS on ${n.shortname || n.nasname}`}
                            className={cn(
                                "p-1.5 text-zinc-500 hover:text-amber-400 hover:bg-zinc-800 transition-all rounded",
                                probingNasId === n.id && "animate-spin text-amber-500"
                            )}
                        >
                            <Activity size={14} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onEdit(n)}
                            title={`Edit ${n.shortname || n.nasname}`}
                            aria-label={`Edit ${n.shortname || n.nasname}`}
                            className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all rounded"
                        >
                            <Edit size={14} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onAnalytics(n)}
                            title={`Open analytics for ${n.shortname || n.nasname}`}
                            aria-label={`Open analytics for ${n.shortname || n.nasname}`}
                            className="p-1.5 text-zinc-500 hover:text-blue-400 hover:bg-zinc-800 transition-all rounded"
                        >
                            <ExternalLink size={14} />
                        </button>
                        <button
                            type="button"
                            onClick={() => onDelete(n)}
                            title={`Delete ${n.shortname || n.nasname}`}
                            aria-label={`Delete ${n.shortname || n.nasname}`}
                            className="p-1.5 text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all rounded"
                        >
                            <Trash size={14} />
                        </button>
                    </div>
                )}
                enableRowSelection
                _selectedRows={selectedNas}
                onSelectionChange={onSelectionChange}
                density="compact"
                hidePagination={hidePagination}
                borderless
                rowClassName={cn("group transition-all duration-200", data.length === 0 && hasActiveFilters ? "opacity-40" : "")}
                pageSize={10}
                minRows={10}
                emptyAction={data.length === 0 ? (
                    hasActiveFilters ? (
                        <button
                            ref={clearBtnRef}
                            type="button"
                            onClick={onClearFilters}
                            className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-all shadow-lg"
                        >
                            Clear filters
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => onAddNas?.()}
                            className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-all shadow-lg"
                        >
                            Add NAS
                        </button>
                    )
                ) : null}
                emptyIcon={hasActiveFilters ? <Filter size={28} className="text-zinc-700" /> : <BareMetalServer size={28} className="text-zinc-700" />}
                emptyTitle={hasActiveFilters ? "No NAS matches current filters" : "No NAS registered"}
                emptyDescription={hasActiveFilters ? "Try adjusting or clearing your active filters" : "Infrastructure registry is currently empty"}
                footer={(table) => (
                    <td colSpan={11} className="px-4 py-3 bg-[#0f0f11] border-t border-zinc-800/50">
                        {data.length > 0 && (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-[10px] font-bold text-zinc-500 tracking-wider">
                                    <span>Registry navigation</span>
                                    <div className="w-1 h-1 rounded-full bg-zinc-800" />
                                    <span className="text-zinc-300 font-mono">
                                        {table.getPageCount() > 1
                                            ? `Page ${table.getState().pagination.pageIndex + 1} / ${table.getPageCount()}`
                                            : `${data.length} assets synchronized`
                                        }
                                    </span>
                                </div>

                                <div className="flex items-center gap-6">
                                    {!hidePagination && (
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-bold text-zinc-500 tracking-wider">Rows per page</span>
                                            <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded overflow-hidden">
                                                {[10, 20, 50, 100].map((size) => (
                                                    <button
                                                        type="button"
                                                        key={size}
                                                        onClick={() => table.setPageSize(size)}
                                                        className={cn(
                                                            "px-2.5 py-0.5 text-[10px] font-bold transition-all border-r last:border-0 border-zinc-800 tabular-nums",
                                                            table.getState().pagination.pageSize === size
                                                                ? "bg-zinc-800 text-zinc-100"
                                                                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900"
                                                        )}
                                                    >
                                                        {size}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {table.getPageCount() > 1 && (
                                        <div className="flex items-center gap-1 border-l border-zinc-800/60 pl-6">
                                            <button
                                                type="button"
                                                onClick={() => table.previousPage()}
                                                disabled={!table.getCanPreviousPage()}
                                                aria-label="Previous page"
                                                className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                            >
                                                <ChevronLeft size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => table.nextPage()}
                                                disabled={!table.getCanNextPage()}
                                                aria-label="Next page"
                                                className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                            >
                                                <ChevronRight size={14} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </td>
                )}
            />
        </div>
    );
}
