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
import { cn } from '@/lib/utils';
import { apiPost } from '@/lib/api-client';
import { useToast } from '@/context/ToastContext';
import type { NasRow, NasInventoryStatus } from '../nas-inventory.types';
import {
    deriveStandardStatus,
    formatUptime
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
    onRefresh
}: NasTableProps): React.ReactElement {



    const { showSuccess, showError } = useToast();
    const [probingNasId, setProbingNasId] = useState<number | null>(null);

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
        } catch (err: any) {
            showError(err.message || 'Failed to trigger active RADIUS probe.');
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
            size: 240,
            className: 'w-full',
            cell: (n) => (
                <div className="flex items-center gap-3 py-1 group/id cursor-pointer" onClick={() => onAnalytics(n)}>
                    <div className={cn(
                        "w-1 h-3 rounded-full",
                        n.is_enabled && !n.is_online ? "bg-rose-500 animate-pulse" : n.is_enabled ? "bg-emerald-500" : "bg-zinc-700"
                    )} />
                    <div className="flex flex-col">
                        <span className="font-semibold text-zinc-100 group-hover/id:text-blue-400 active:scale-[0.98] transition-all tracking-tight text-[12px]">
                            {n.shortname || n.nasname}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-medium tabular-nums">
                            {n.nasname}
                        </span>
                    </div>
                    <ExternalLink size={10} className="opacity-0 group-hover/id:opacity-60 transition-opacity text-blue-400 mt-0.5" />
                </div>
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
                        MAC: {n.management_mac || '---'}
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
                        {sites.find(s => s.id === n.site_id)?.name || 'Default Site'}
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
                <div className="flex flex-col">
                    <span className="text-zinc-100 font-semibold tabular-nums text-[11px] whitespace-nowrap">
                        {formatUptime(n.uptime_seconds)}
                    </span>
                    <span className="text-[10px] text-zinc-500 font-medium whitespace-nowrap">
                        {n.uptime_seconds ? `${n.uptime_seconds.toLocaleString()}s` : 'no telemetry'}
                    </span>
                </div>
            )
        },
        {
            header: 'Telemetry',
            accessorKey: 'last_seen',
            sortable: false,
            size: 210,
            cell: (n) => {
                const channels = n.telemetry_channels;
                const rows = [
                    ['SNMP', channels?.snmp],
                    ['FLOW', channels?.flow],
                    ['DNS', channels?.dns],
                    ['RAD', channels?.radius],
                ] as const;

                return (
                    <div className="flex flex-wrap gap-1 max-w-[190px]">
                        {rows.map(([label, channel]) => (
                            <NasTelemetryBadge
                                key={label}
                                label={label}
                                state={channel?.state || 'unknown'}
                                title={`${channel?.source || 'unknown'}: ${channel?.reason || channel?.state || 'unknown'}${channel?.last_seen ? ` | last seen ${channel.last_seen}` : ''}`}
                            />
                        ))}
                    </div>
                );
            }
        },
        {
            header: 'Status',
            accessorKey: 'is_online',
            sortable: true,
            align: 'center',
            size: 130,
            cell: (n) => {
                // [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
                // CHANGE  : Implemented layered dual-color status. Inner dot/text shows current logical status (e.g. RADIUS Idle is Gray), while outer border indicates network infrastructure health (Red = Ping/Loss/Latency issue, Yellow = SNMP timeout, Green = healthy).
                // REASON  : User wanted a clear view of physical connection health (Ping/SNMP) even if the logical status is in a gray/idle state.
                // IMPACT  : NAS table status column presentation.
                // REF     : none

                let label = 'Online';
                let bg = 'bg-emerald-500/10';
                let color = 'text-emerald-400';
                let dotColor = 'bg-emerald-400';
                let tooltip = `Fully Operational: ICMP ping, SNMP telemetry, and RADIUS traffic are all active for ${n.shortname || n.nasname}.`;
                let animateDot = false;

                const latencyStr = typeof n.latency_ms === 'number' ? `${n.latency_ms.toFixed(3)}ms` : 'N/A';
                const vendorStr = n.vendor || n.type || 'device';

                if (!n.is_enabled) {
                    // ── DISABLED ───────────────────────────────────────────────────
                    label = 'Disabled';
                    bg = 'bg-zinc-900';
                    color = 'text-zinc-500';
                    dotColor = 'bg-zinc-600';
                    tooltip = 'Disabled: This NAS is administratively disabled. No monitoring (ping/SNMP) or RADIUS packet processing is active.';

                } else if (!n.is_online) {
                    // ── OFFLINE (ICMP Failed) ───────────────────────────────────────
                    label = 'Offline';
                    bg = 'bg-rose-500/10';
                    color = 'text-rose-400';
                    dotColor = 'bg-rose-400';
                    animateDot = true;
                    const secretNote = !n.has_secret ? ' Shared RADIUS secret is also missing.' : '';
                    tooltip = `Host Unreachable: ICMP ping to ${n.nasname} failed (no response). Diagnosis: (1) Device is powered off or network cables are unplugged; (2) Upstream switch/router port is down; (3) Firewall/ACL is blocking ICMP; (4) Device IP configuration is incorrect.${secretNote}`;

                } else if (!n.is_snmp_active) {
                    // ── SNMP TIMEOUT (Ping works, SNMP fails) ──────────────────────
                    label = 'SNMP Timeout';
                    bg = 'bg-amber-500/10';
                    color = 'text-amber-400';
                    dotColor = 'bg-amber-400';
                    animateDot = true;
                    const snmpVer = n.snmp_version?.toUpperCase() || 'v2c';
                    const snmpPort = n.snmp_port || 161;
                    if (n.snmp_version === 'v3') {
                        const secName = n.snmp_security_name || '(none)';
                        tooltip = `SNMP ${snmpVer} Timeout: Ping is successful (Latency: ${latencyStr}), but SNMP requests timed out. Diagnosis: (1) Security name "${secName}" or auth/privacy keys are wrong; (2) SNMP service is disabled on the device; (3) UDP port ${snmpPort} is blocked by a firewall.`;
                    } else {
                        const community = n.community ? 'configured' : 'empty';
                        tooltip = `SNMP ${snmpVer} Timeout: Ping is successful (Latency: ${latencyStr}), but SNMP requests on UDP ${snmpPort} timed out. Diagnosis: (1) Community string (${community}) mismatch; (2) SNMP service is disabled or server IP is not in the allowed managers list; (3) UDP port ${snmpPort} is blocked.`;
                    }

                } else if (!n.is_radius_active) {
                    // ── RADIUS STATES (3-tier) ────────────────────────────────────
                    const sessions = n.active_sessions ?? 0;
                    const hasSeen = !!n.last_radius_seen;
                    const hasSecret = n.has_secret;
                    const lastSeenStr = hasSeen
                        ? new Date(n.last_radius_seen!).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })
                        : null;

                    if (sessions > 0) {
                        // Genuine anomaly: active sessions exist on device but RADIUS traffic is dead
                        label = 'RADIUS Silent';
                        bg = 'bg-orange-500/10';
                        color = 'text-orange-400';
                        dotColor = 'bg-orange-400';
                        animateDot = true;
                        if (!hasSecret) {
                            tooltip = `RADIUS Secret Missing: Ping & SNMP are healthy (Latency: ${latencyStr}), and ${sessions} user sessions are active, but no RADIUS accounting packets are received because the shared secret is missing in database. FreeRADIUS is rejecting all traffic. Add the shared secret.`;
                        } else {
                            tooltip = `RADIUS Silent: Ping & SNMP are healthy (Latency: ${latencyStr}), and ${sessions} user sessions are active, but no RADIUS accounting packets are received. Diagnosis: (1) Shared secret mismatch between NAS and FreeRADIUS; (2) UDP ports 1812/1813 are blocked by firewall; (3) Wrong RADIUS server IP on the NAS. Check /var/log/freeradius/radius.log for Message-Authenticator errors.`;
                        }
                    } else if (hasSeen) {
                        // Normal behavior: off-hours, zero sessions, but has had traffic before
                        label = 'RADIUS Idle';
                        bg = 'bg-zinc-900';
                        color = 'text-zinc-400';
                        dotColor = 'bg-zinc-500';
                        animateDot = false;
                        tooltip = `RADIUS Idle (Normal): Ping & SNMP telemetry are fully healthy (Latency: ${latencyStr}). There are currently 0 active user sessions. Last RADIUS activity: ${lastSeenStr}. This is normal and expected off-hours behavior. Status will return to Online once users connect.`;
                    } else {
                        // Never seen RADIUS traffic
                        label = 'Not Seen';
                        bg = 'bg-zinc-900';
                        color = 'text-zinc-500';
                        dotColor = 'bg-zinc-600';
                        animateDot = false;
                        if (!hasSecret) {
                            tooltip = `RADIUS Not Seen: Ping & SNMP telemetry are fully healthy (Latency: ${latencyStr}). However, no RADIUS traffic has ever been received and the shared secret is missing in database. Configure the shared secret on the device and edit it here.`;
                        } else {
                            tooltip = `RADIUS Not Seen: Ping & SNMP telemetry are fully healthy (Latency: ${latencyStr}). No RADIUS traffic has ever been received from this device. Diagnosis: (1) RADIUS configuration (IP/ports) has not been set up on the NAS device; (2) Shared secret mismatch; (3) Mode of operation (hotspot/PPPoE) is not sending RADIUS packets.`;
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

                return (
                    <div className="flex flex-col items-center justify-center py-1">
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
                            {!n.is_enabled ? '--' : sessions.toLocaleString()}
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

                const wanList = Array.isArray((n.interface_info as Record<string, unknown> | undefined)?.wan_interfaces)
                    ? ((n.interface_info as Record<string, unknown>).wan_interfaces as string[])
                    : [];

                let rxBps = n.traffic_in_bps || 0;
                let txBps = n.traffic_out_bps || 0;
                let isWanAggregated = false;

                if (wanList.length > 0 && Array.isArray(n.interfaces)) {
                    const filteredIfaces = n.interfaces.filter(i => i && wanList.includes(i.name));
                    if (filteredIfaces.length > 0) {
                        rxBps = filteredIfaces.reduce((acc, i) => acc + (i.traffic_in_bps || 0), 0);
                        txBps = filteredIfaces.reduce((acc, i) => acc + (i.traffic_out_bps || 0), 0);
                        isWanAggregated = true;
                    }
                }

                return (
                    <div className="flex items-center gap-2 tabular-nums text-[11px] font-black justify-center">
                        {isWanAggregated && (
                            <span className="text-[8px] font-bold text-cyan-400 px-1 py-0.2 bg-cyan-950/60 border border-cyan-800/40 rounded tracking-tighter" title="Sum of tagged WAN uplink interfaces">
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
        }
    ], [sites, onAnalytics]);

    return (
        <div className="relative bg-[#0c0c0e]">

            <DataTable<NasRow>
                data={data}
                columns={columns}
                loading={loading}
                actions={(n: NasRow) => (
                    <div className="flex items-center justify-center gap-1 opacity-40 group-hover:opacity-100 transition-all duration-200">
                        <button
                            onClick={() => handleProbeRadius(n)}
                            disabled={probingNasId === n.id}
                            title="Active Bidirectional RADIUS Probe (UDP 3799 Loopback)"
                            className={cn(
                                "p-1.5 text-zinc-500 hover:text-amber-400 hover:bg-zinc-800 transition-all rounded",
                                probingNasId === n.id && "animate-spin text-amber-500"
                            )}
                        >
                            <Activity size={14} />
                        </button>
                        <button
                            onClick={() => onEdit(n)}
                            className="p-1.5 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-800 transition-all rounded"
                        >
                            <Edit size={14} />
                        </button>
                        <button
                            onClick={() => onAnalytics(n)}
                            className="p-1.5 text-zinc-500 hover:text-blue-400 hover:bg-zinc-800 transition-all rounded"
                        >
                            <ExternalLink size={14} />
                        </button>
                        <button
                            onClick={() => onDelete(n)}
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
                            onClick={onClearFilters}
                            className="mt-2 h-9 px-6 bg-zinc-200 hover:bg-white text-zinc-950 text-[11px] font-bold rounded transition-all shadow-lg"
                        >
                            Clear Filters
                        </button>
                    ) : (
                        <button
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
                                                onClick={() => table.previousPage()}
                                                disabled={!table.getCanPreviousPage()}
                                                className="p-1 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-200 disabled:opacity-20 transition-all border border-zinc-800 rounded"
                                            >
                                                <ChevronLeft size={14} />
                                            </button>
                                            <button
                                                onClick={() => table.nextPage()}
                                                disabled={!table.getCanNextPage()}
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
