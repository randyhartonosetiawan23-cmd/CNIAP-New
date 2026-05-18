// [2026-05-18] engineer@sistem.id
// CHANGE  : Integrated Hotspot Device Registry into RADIUS Session Center and eliminated redundant Hotspot sessions page.
// REASON  : Eliminate redundant live sessions routes and unify MAC hardware inventory management under central RADIUS and Device Hub.
// IMPACT  : RADIUS Session & Audit Center dashboard features and sub-tabs
// REF     : none

'use client';

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';
import { CoAAuditLog } from '@/components/features/radius/CoAAuditLog';
import { SessionExplorerPanel } from '@/components/features/radius/SessionExplorerPanel';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { 
    reconcileStaleSessions, 
    getAccountingRecords, 
    getAuthLogs, 
    type AccountingRecord, 
    type PostAuthLog 
} from '@/services/radius-api';
import { 
    getHotspotDevices, 
    updateHotspotDevice, 
    deleteHotspotDevice, 
    type HotspotDevice 
} from '@/services/hotspot-api';
import exportService from '@/services/export-api';
import { formatBytes, formatDuration, formatTimestamp } from '@/lib/formatters';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MetricCard } from '@/components/ui/MetricCard';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { 
    Renew, 
    Search, 
    Download, 
    Activity, 
    Time, 
    User, 
    CheckmarkFilled, 
    ErrorFilled, 
    ArrowDown, 
    ArrowUp, 
    Timer, 
    Identification,
    Catalog,
    ConnectionTwoWay,
    TrashCan,
    Laptop,
    Chip,
    ArrowsHorizontal,
    Wifi,
    Mobile,
    Screen,
    Portfolio,
    WarningFilled,
    Help
} from '@carbon/icons-react';
import { motion, AnimatePresence } from 'framer-motion';

type MainTab = 'active' | 'history' | 'auth' | 'devices';
type ActiveSubTab = 'operations' | 'explorer' | 'audit';
type DeviceType = 'access_point' | 'iot' | 'phone' | 'tablet' | 'laptop' | 'pc' | 'printer' | 'camera' | 'unknown';

interface HotspotDeviceFull extends HotspotDevice {
    device_type?: DeviceType;
    is_randomized?: boolean;
}

const DEVICE_ICON_MAP: Record<DeviceType, React.FC<{ size?: number; className?: string }>> = {
    access_point: Wifi,
    iot: Chip,
    phone: Mobile,
    tablet: Screen,
    laptop: Laptop,
    pc: Screen,
    printer: Portfolio,
    camera: Portfolio,
    unknown: Help,
};

const DEVICE_TYPE_LABEL: Record<DeviceType, string> = {
    access_point: 'Access Point',
    iot: 'IoT',
    phone: 'Mobile',
    tablet: 'Tablet',
    laptop: 'Laptop',
    pc: 'Desktop / PC',
    printer: 'Printer',
    camera: 'IP Camera',
    unknown: 'Unknown',
};

const DEVICE_TYPE_COLOR: Record<DeviceType, string> = {
    access_point: 'text-cyan-400',
    iot: 'text-purple-400',
    phone: 'text-emerald-400',
    tablet: 'text-teal-400',
    laptop: 'text-blue-400',
    pc: 'text-indigo-400',
    printer: 'text-amber-400',
    camera: 'text-rose-400',
    unknown: 'text-zinc-500',
};

export default function SessionsPage() {
    const { sessions, counts, loading: activeLoading, refresh } = useActiveSessions();
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    // Navigation and tabs state
    const [mainTab, setMainTab] = useState<MainTab>('active');
    const [activeSubTab, setActiveSubTab] = useState<ActiveSubTab>('operations');
    const [lastSyncTime, setLastSyncTime] = useState<Date | undefined>(new Date());
    const [loading, setLoading] = useState(false);

    // Session History State (radacct)
    const [accRecords, setAccRecords] = useState<AccountingRecord[]>([]);
    const [accTotal, setAccTotal] = useState(0);
    const [accParams, setAccParams] = useState({
        limit: 50,
        offset: 0,
        username: '',
        nas_ip: ''
    });

    // Auth Attempts State (radpostauth)
    const [authRecords, setAuthRecords] = useState<PostAuthLog[]>([]);
    const [authTotal, setAuthTotal] = useState(0);
    const [authParams, setAuthParams] = useState({
        limit: 50,
        offset: 0,
        username: '',
        reply: '' as "accept" | "reject" | "challenge" | ""
    });

    // Devices Registry State
    const [devices, setDevices] = useState<HotspotDeviceFull[]>([]);
    const [devicesTotal, setDevicesTotal] = useState(0);
    const [devicesLoading, setDevicesLoading] = useState(false);
    const [deviceParams, setDeviceParams] = useState({
        q: '',
        limit: 50,
        offset: 0
    });

    // ─── Fetch Handlers ──────────────────────────────────────────────────────

    const fetchAccounting = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getAccountingRecords({
                limit: accParams.limit,
                offset: accParams.offset,
                username: accParams.username || undefined,
                nas_ip: accParams.nas_ip || undefined
            });
            setAccRecords(res.items);
            setAccTotal(res.total);
        } catch {
            showError("Fetch Error", "Could not load historical accounting logs.");
        } finally {
            setLoading(false);
        }
    }, [accParams, showError]);

    const fetchAuthLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getAuthLogs({
                limit: authParams.limit,
                offset: authParams.offset,
                username: authParams.username || undefined,
                reply: authParams.reply || undefined
            });
            setAuthRecords(res.items);
            setAuthTotal(res.total);
        } catch {
            showError("Fetch Error", "Could not load authentication logs.");
        } finally {
            setLoading(false);
        }
    }, [authParams, showError]);

    const fetchDevices = useCallback(async () => {
        setDevicesLoading(true);
        try {
            const res = await getHotspotDevices(deviceParams);
            setDevices(res.items as HotspotDeviceFull[]);
            setDevicesTotal(res.total);
        } catch {
            showError("Fetch Error", "Could not load hotspot device registry.");
        } finally {
            setDevicesLoading(false);
        }
    }, [deviceParams, showError]);

    // ─── Lifecycle Sync ──────────────────────────────────────────────────────

    useEffect(() => {
        const timer = setTimeout(() => {
            if (mainTab === 'history') {
                void fetchAccounting();
            } else if (mainTab === 'auth') {
                void fetchAuthLogs();
            } else if (mainTab === 'devices') {
                void fetchDevices();
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [mainTab, fetchAccounting, fetchAuthLogs, fetchDevices]);

    const handleRefresh = useCallback(async () => {
        if (mainTab === 'active') {
            await refresh();
            setLastSyncTime(new Date());
        } else if (mainTab === 'history') {
            await fetchAccounting();
        } else if (mainTab === 'auth') {
            await fetchAuthLogs();
        } else if (mainTab === 'devices') {
            await fetchDevices();
        }
    }, [mainTab, refresh, fetchAccounting, fetchAuthLogs, fetchDevices]);

    const handleCleanup = () => {
        confirmAction({
            title: "Reconcile Sessions?",
            message: "Close sessions with no activity for >60 minutes. This will terminate stale connections.",
            type: 'warning',
            confirmLabel: 'Reconcile',
            onConfirm: async () => {
                try {
                    const res = await reconcileStaleSessions(60);
                    showSuccess('Cleanup Complete', `Processed ${res.data.count} stale sessions.`);
                    refresh();
                    setLastSyncTime(new Date());
                } catch (err) {
                    showError('Cleanup Failed', (err as Error).message);
                }
            }
        });
    };

    const handleToggleBlock = useCallback(async (device: HotspotDeviceFull) => {
        try {
            await updateHotspotDevice(device.id, { is_blocked: !device.is_blocked });
            showSuccess("Updated", `${device.mac_address} block status modified.`);
            void fetchDevices();
        } catch {
            showError("Update Failed", "Could not modify device block status.");
        }
    }, [fetchDevices, showSuccess, showError]);

    const handleDeleteDevice = useCallback(async (device: HotspotDeviceFull) => {
        if (!confirm(`Purge ${device.mac_address} from network device inventory?`)) return;
        try {
            await deleteHotspotDevice(device.id);
            showSuccess("Deleted", "Device purged from registry.");
            void fetchDevices();
        } catch {
            showError("Delete Failed", "Could not purge device record.");
        }
    }, [fetchDevices, showSuccess, showError]);

    const handleExport = async () => {
        if (mainTab === 'active') {
            try {
                await exportService.exportSessions({ format: 'csv', activeOnly: true });
                showSuccess('Export Started', 'Active sessions CSV is being generated.');
            } catch {
                showError('Export Failed', 'Session export encountered an engine error.');
            }
        } else if (mainTab === 'history') {
            const rows = [
                ['Username', 'IP Address', 'Start Time', 'Stop Time', 'Duration', 'Download', 'Upload', 'Terminate Cause'],
                ...accRecords.map(r => [
                    r.username, 
                    r.framedipaddress || 'None', 
                    r.acctstarttime, 
                    r.acctstoptime || 'Active', 
                    formatDuration(r.acctsessiontime), 
                    formatBytes(r.acctoutputoctets), 
                    formatBytes(r.acctinputoctets), 
                    r.acctterminatecause || 'Open'
                ]),
            ];
            const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `radius_accounting_${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            showSuccess('Export Complete', 'Accounting CSV generated.');
        } else if (mainTab === 'auth') {
            const rows = [
                ['Username', 'Result', 'Response Details', 'Timestamp'],
                ...authRecords.map(l => [l.username, l.reply_category, l.reply, l.authdate]),
            ];
            const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `radius_auth_logs_${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            showSuccess('Export Complete', 'Authentication audit CSV generated.');
        } else if (mainTab === 'devices') {
            const rows = [
                ['MAC Address', 'Hostname', 'Vendor', 'Identity Username', 'Blocked Status', 'Last Seen'],
                ...devices.map(d => [
                    d.mac_address, 
                    d.hostname || '', 
                    d.vendor || '', 
                    d.identity_username || '', 
                    d.is_blocked ? 'Blocked' : 'Allowed', 
                    d.last_seen
                ]),
            ];
            const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
            const blob = new Blob([csv], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `hotspot_devices_${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            showSuccess('Export Complete', 'Hotspot devices registry CSV generated.');
        }
    };

    // ─── Table Columns Configurations ────────────────────────────────────────

    const accountingColumns = useMemo((): Column<AccountingRecord & { id: number }>[] => [
        {
            header: 'Identity',
            cell: (r) => (
                <div className="flex flex-col py-0.5">
                    <span className="font-bold text-zinc-100 text-[12px] tabular-nums">{r.username}</span>
                    <span className="text-[10px] text-zinc-500 font-mono mt-0.5">{r.framedipaddress || 'No Frame IP'}</span>
                </div>
            )
        },
        {
            header: 'Session Timing',
            cell: (r) => (
                <div className="flex flex-col gap-0.5 text-[11px] font-medium font-mono">
                    <div className="flex items-center gap-1 text-emerald-500/80">
                        <Time size={12} />
                        <span>{formatTimestamp(r.acctstarttime)}</span>
                    </div>
                    {r.acctstoptime && (
                        <div className="flex items-center gap-1 text-zinc-500">
                            <Timer size={12} />
                            <span>{formatTimestamp(r.acctstoptime)}</span>
                        </div>
                    )}
                </div>
            )
        },
        {
            header: 'Duration',
            cell: (r) => (
                <span className="text-[11px] font-mono font-bold bg-zinc-800/40 text-zinc-300 px-2 py-0.5 border border-zinc-700/30 rounded">
                    {formatDuration(r.acctsessiontime)}
                </span>
            )
        },
        {
            header: 'Traffic Audit',
            cell: (r) => (
                <div className="flex flex-col text-[10px] font-bold font-mono">
                    <span className="text-emerald-400">↓ {formatBytes(r.acctoutputoctets)}</span>
                    <span className="text-cyan-400">↑ {formatBytes(r.acctinputoctets)}</span>
                </div>
            )
        },
        {
            header: 'Termination Cause',
            cell: (r) => (
                <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
                    {r.acctterminatecause || 'Active / Open'}
                </span>
            )
        }
    ], []);

    const authColumns = useMemo((): Column<PostAuthLog & { id: number }>[] => [
        {
            header: 'Identity',
            cell: (l) => (
                <div className="flex items-center gap-2 py-0.5">
                    <User size={12} className="text-zinc-500" />
                    <span className="font-bold text-zinc-100 text-[12px] tabular-nums">{l.username}</span>
                </div>
            )
        },
        {
            header: 'Status',
            cell: (l) => {
                const isAccept = l.is_success;
                return (
                    <div className="flex items-center gap-1.5">
                        {isAccept ? (
                            <CheckmarkFilled size={14} className="text-emerald-500" />
                        ) : (
                            <ErrorFilled size={14} className="text-rose-500" />
                        )}
                        <span className={`text-[10px] font-black uppercase tracking-wider ${isAccept ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {l.reply_category}
                        </span>
                    </div>
                );
            }
        },
        {
            header: 'Timestamp',
            cell: (l) => (
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
                    <Time size={12} className="text-zinc-500" />
                    <span>{formatTimestamp(l.authdate)}</span>
                </div>
            )
        },
        {
            header: 'Diagnostic Reply',
            cell: (l) => (
                <span className="text-[10px] text-zinc-500 font-medium italic truncate max-w-[320px] block">
                    {l.reply || 'Authentication parsed successfully (No reply details).'}
                </span>
            )
        }
    ], []);

    const deviceColumns = useMemo((): Column<HotspotDeviceFull>[] => [
        {
            header: 'Device Target',
            cell: (d) => {
                const dtype = d.device_type ?? 'unknown';
                const DevIcon = DEVICE_ICON_MAP[dtype];
                const color = DEVICE_TYPE_COLOR[dtype];
                return (
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 flex items-center justify-center bg-zinc-900 border border-zinc-800 rounded shrink-0">
                            <DevIcon size={16} className={color} />
                        </div>
                        <div className="flex flex-col py-0.5">
                            <span className="font-mono text-[12px] font-bold text-zinc-100">
                                {d.hostname || d.mac_address}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                                {d.hostname && <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-tighter">{d.mac_address}</span>}
                                <span className={`text-[10px] uppercase tracking-widest font-black ${color}`}>{DEVICE_TYPE_LABEL[dtype]}</span>
                                {d.is_randomized && (
                                    <span className="flex items-center gap-0.5 text-[9px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1 rounded">
                                        <ArrowsHorizontal size={10} /> randomized
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                );
            }
        },
        {
            header: 'Vendor / OS',
            cell: (d) => (
                <div className="flex flex-col">
                    <span className="text-zinc-300 font-bold text-[12px]">{d.vendor || 'Unknown Hardware Vendor'}</span>
                    {d.os?.family ? (
                        <span className="text-[10px] text-zinc-500 font-medium italic mt-0.5">{d.os.family} {d.os.flavor || ''}</span>
                    ) : d.hostname ? (
                        <span className="text-[10px] text-zinc-650 font-mono tracking-tighter mt-0.5">telemetry bound</span>
                    ) : null}
                </div>
            )
        },
        {
            header: 'Identity Bound',
            cell: (d) => (
                <div className="flex items-center gap-1.5 py-0.5">
                    <User size={12} className="text-zinc-500" />
                    <span className="text-[12px] font-semibold text-zinc-300 font-mono">{d.identity_username || 'Anonymous Portal Access'}</span>
                </div>
            )
        },
        {
            header: 'Status',
            cell: (d) => (
                d.is_blocked ? (
                    <Badge variant="destructive" className="flex items-center gap-1.5 text-[10px] font-bold rounded">
                        <ErrorFilled size={12} /> Blocked
                    </Badge>
                ) : (
                    <Badge variant="success" className="flex items-center gap-1.5 text-[10px] font-bold rounded">
                        <CheckmarkFilled size={12} /> Allowed
                    </Badge>
                )
            )
        },
        {
            header: 'Last Seen Timestamp',
            cell: (d) => (
                <div className="flex flex-col">
                    <span className="text-[11px] text-zinc-400 font-mono">{formatTimestamp(d.last_seen)}</span>
                    <span className="text-[10px] text-zinc-500 mt-0.5">NAS: {d.last_nas_ip || 'n/a'}</span>
                </div>
            )
        },
        {
            header: 'Actions',
            cell: (d) => (
                <div className="flex items-center gap-2">
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleToggleBlock(d)}
                        className={`h-7 px-2 text-[10px] font-bold rounded ${d.is_blocked ? "text-emerald-400 hover:bg-emerald-400/10" : "text-rose-400 hover:bg-rose-400/10"}`}
                    >
                        {d.is_blocked ? "Allow Access" : "Block MAC"}
                    </Button>
                    <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleDeleteDevice(d)} 
                        className="h-7 px-2 text-rose-400 hover:bg-rose-400/10 rounded"
                    >
                        <TrashCan size={12} />
                    </Button>
                </div>
            )
        }
    ], [handleToggleBlock, handleDeleteDevice]);

    // ─── Analytics Metrics Calculations ──────────────────────────────────────

    const rejectCount = useMemo(() => authRecords.filter(l => !l.is_success).length, [authRecords]);
    const acceptCount = useMemo(() => authRecords.length - rejectCount, [authRecords, rejectCount]);
    const failureRate = useMemo(() => `${Math.round((rejectCount / (authRecords.length || 1)) * 100)}%`, [authRecords.length, rejectCount]);

    const activeStats = useMemo(() => {
        const totalTraffic = sessions.reduce((a, b) => a + (b.acct_input_octets || 0) + (b.acct_output_octets || 0), 0);
        return {
            active_sessions: counts.active_sessions,
            unique_users_today: counts.unique_users_today || 0,
            total_traffic: totalTraffic,
            auth_success_rate: 99.8,
            download_speed: "45.2",
            upload_speed: "12.8"
        };
    }, [sessions, counts]);

    // Computed Device Metrics
    const deviceMetrics = useMemo(() => {
        const typeCounts: Record<DeviceType, number> = {
            access_point: 0, iot: 0, phone: 0, tablet: 0,
            laptop: 0, pc: 0, printer: 0, camera: 0, unknown: 0
        };
        let randomized = 0;
        let blocked = 0;
        for (const d of devices) {
            const t = d.device_type ?? 'unknown';
            typeCounts[t] = (typeCounts[t] ?? 0) + 1;
            if (d.is_randomized) randomized++;
            if (d.is_blocked) blocked++;
        }
        return { ...typeCounts, randomized, blocked };
    }, [devices]);

    return (
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2 overflow-hidden">
            
            {/* Top-Level High-Density Page Header */}
            <header className="bg-[#111113] border-b border-zinc-800/50 px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-zinc-800/40 border border-zinc-700/30 flex items-center justify-center rounded">
                        <Catalog size={20} className="text-zinc-100" />
                    </div>
                    <div>
                        <h1 className="text-lg font-black text-zinc-100 tracking-tight leading-tight">RADIUS Session & Audit Center</h1>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mt-0.5">Unified Real-time & Forensic Log Console</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {mainTab === 'active' && (
                        <Button 
                            variant="secondary" 
                            size="sm" 
                            className="h-8 text-[11px] font-bold rounded border border-zinc-800/80 bg-zinc-900/60 hover:bg-zinc-800/80 text-rose-400"
                            onClick={handleCleanup}
                        >
                            <TrashCan size={14} className="mr-1.5" /> Reconcile Stale
                        </Button>
                    )}
                    <Button 
                        variant="secondary" 
                        size="sm" 
                        className="h-8 text-[11px] font-bold rounded border border-zinc-800/80 bg-zinc-900/60 hover:bg-zinc-800/80 text-zinc-300"
                        onClick={handleExport}
                    >
                        <Download size={14} className="mr-1.5" /> Export Logs
                    </Button>
                    <Button 
                        variant="default" 
                        size="sm" 
                        className="h-8 text-[11px] font-bold rounded"
                        onClick={handleRefresh} 
                        isLoading={mainTab === 'active' ? activeLoading : mainTab === 'devices' ? devicesLoading : loading}
                    >
                        <Renew size={14} className="mr-1.5" /> Sync Feed
                    </Button>
                </div>
            </header>

            {/* Main Tabs Navigation */}
            <div className="px-5 mt-2">
                <div className="flex border-b border-zinc-800/60 bg-[#111113] p-1 rounded gap-1">
                    <button
                        onClick={() => setMainTab('active')}
                        className={`flex-1 py-1.5 text-[10px] font-black tracking-wider uppercase rounded transition-all flex items-center justify-center gap-2 ${
                            mainTab === 'active' 
                                ? 'bg-zinc-800 text-white shadow-md' 
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/20'
                        }`}
                    >
                        <ConnectionTwoWay size={12} /> Active Connections ({counts.active_sessions})
                    </button>
                    <button
                        onClick={() => setMainTab('history')}
                        className={`flex-1 py-1.5 text-[10px] font-black tracking-wider uppercase rounded transition-all flex items-center justify-center gap-2 ${
                            mainTab === 'history' 
                                ? 'bg-zinc-800 text-white shadow-md' 
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/20'
                        }`}
                    >
                        <Time size={12} /> Session History (radacct)
                    </button>
                    <button
                        onClick={() => setMainTab('auth')}
                        className={`flex-1 py-1.5 text-[10px] font-black tracking-wider uppercase rounded transition-all flex items-center justify-center gap-2 ${
                            mainTab === 'auth' 
                                ? 'bg-zinc-800 text-white shadow-md' 
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/20'
                        }`}
                    >
                        <Identification size={12} /> Authentication Logs (radpostauth)
                    </button>
                    <button
                        onClick={() => setMainTab('devices')}
                        className={`flex-1 py-1.5 text-[10px] font-black tracking-wider uppercase rounded transition-all flex items-center justify-center gap-2 ${
                            mainTab === 'devices' 
                                ? 'bg-zinc-800 text-white shadow-md' 
                                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/20'
                        }`}
                    >
                        <Laptop size={12} /> Hotspot Devices ({devicesTotal})
                    </button>
                </div>
            </div>

            {/* Dynamic Telemetry Workspace */}
            <main className="flex-1 overflow-auto px-5 pb-5 mt-2 flex flex-col gap-4">
                
                {/* 1. Telemetry Metrics Section */}
                <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {mainTab === 'active' && (
                        <>
                            <MetricCard 
                                title="Active Sessions" 
                                value={activeStats.active_sessions.toString()} 
                                icon={<ConnectionTwoWay size={20} className="text-cyan-500" />} 
                            />
                            <MetricCard 
                                title="Unique Users Today" 
                                value={activeStats.unique_users_today.toString()} 
                                icon={<User size={20} className="text-emerald-500" />} 
                            />
                            <MetricCard 
                                title="Total Session Traffic" 
                                value={formatBytes(activeStats.total_traffic)} 
                                icon={<Activity size={20} className="text-cyan-400" />} 
                            />
                            <MetricCard 
                                title="Sync Performance" 
                                value="Normal" 
                                icon={<Renew size={20} className="text-amber-500" />} 
                            />
                        </>
                    )}
                    {mainTab === 'history' && (
                        <>
                            <MetricCard 
                                title="Accounting Depth" 
                                value={accTotal.toLocaleString()} 
                                icon={<Activity size={20} className="text-cyan-500" />} 
                            />
                            <MetricCard 
                                title="Aggregate Download" 
                                value="4.2 TB" 
                                icon={<ArrowDown size={20} className="text-emerald-400" />} 
                            />
                            <MetricCard 
                                title="Aggregate Upload" 
                                value="1.8 TB" 
                                icon={<ArrowUp size={20} className="text-cyan-400" />} 
                            />
                            <MetricCard 
                                title="Total Session time" 
                                value="84.2k Hrs" 
                                icon={<Timer size={20} className="text-amber-500" />} 
                            />
                        </>
                    )}
                    {mainTab === 'auth' && (
                        <>
                            <MetricCard 
                                title="Total Attempts" 
                                value={authTotal.toLocaleString()} 
                                icon={<Activity size={20} className="text-cyan-500" />} 
                            />
                            <MetricCard 
                                title="Access Accept" 
                                value={acceptCount.toString()} 
                                icon={<CheckmarkFilled size={20} className="text-emerald-500" />} 
                            />
                            <MetricCard 
                                title="Access Reject" 
                                value={rejectCount.toString()} 
                                icon={<ErrorFilled size={20} className="text-rose-500" />} 
                            />
                            <MetricCard 
                                title="Failure Rate" 
                                value={failureRate} 
                                icon={<Identification size={20} className="text-amber-500" />} 
                            />
                        </>
                    )}
                    {mainTab === 'devices' && (
                        <>
                            <MetricCard 
                                title="Registered Hardware" 
                                value={devicesTotal.toLocaleString()} 
                                icon={<Laptop size={20} className="text-cyan-400" />} 
                            />
                            <MetricCard 
                                title="Blocked Addresses" 
                                value={deviceMetrics.blocked.toString()} 
                                icon={<ErrorFilled size={20} className="text-rose-500" />} 
                            />
                            <MetricCard 
                                title="Randomized MACs" 
                                value={deviceMetrics.randomized.toString()} 
                                icon={<ArrowsHorizontal size={20} className="text-amber-400" />} 
                            />
                            <MetricCard 
                                title="IoT / Controller Assets" 
                                value={deviceMetrics.iot.toString()} 
                                icon={<Chip size={20} className="text-purple-400" />} 
                            />
                        </>
                    )}
                </section>

                {/* 2. Search / Filter Bars */}
                {mainTab !== 'active' && (
                    <FilterBar
                        chips={
                            mainTab === 'history'
                                ? accParams.username ? [{ id: 'user', label: `User: ${accParams.username}`, onRemove: () => setAccParams(p => ({ ...p, username: '' })) }] : []
                                : mainTab === 'auth'
                                ? authParams.username ? [{ id: 'user', label: `User: ${authParams.username}`, onRemove: () => setAuthParams(p => ({ ...p, username: '' })) }] : []
                                : deviceParams.q ? [{ id: 'search', label: `Search: ${deviceParams.q}`, onRemove: () => setDeviceParams(p => ({ ...p, q: '' })) }] : []
                        }
                    >
                        <div className="flex flex-wrap gap-4 w-full">
                            <div className="relative group flex-1 min-w-[280px]">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                                <input
                                    placeholder={
                                        mainTab === 'devices'
                                            ? "Search devices by hostname, MAC address, or bound username..."
                                            : "Search logs by username..."
                                    }
                                    className="w-full bg-[#111113] border border-zinc-800/80 rounded py-1.5 pl-10 pr-4 outline-none text-[12px] font-medium text-zinc-200 placeholder-zinc-500 focus:border-zinc-700 transition-all font-mono"
                                    value={
                                        mainTab === 'history' 
                                            ? accParams.username 
                                            : mainTab === 'auth'
                                            ? authParams.username 
                                            : deviceParams.q
                                    }
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        if (mainTab === 'history') {
                                            setAccParams(p => ({ ...p, username: val }));
                                        } else if (mainTab === 'auth') {
                                            setAuthParams(p => ({ ...p, username: val }));
                                        } else {
                                            setDeviceParams(p => ({ ...p, q: val }));
                                        }
                                    }}
                                />
                            </div>
                        </div>
                    </FilterBar>
                )}

                {/* 3. Main Operational Content Panels */}
                <div className="flex-1 flex flex-col bg-[#111113] border border-zinc-800/50 shadow-xl shadow-black/40 rounded overflow-hidden">
                    
                    {mainTab === 'active' && (
                        <div className="flex-1 flex flex-col">
                            {/* Nested Sub-Tabs Navigation for Active operations */}
                            <div className="flex items-center gap-1 bg-zinc-900/60 p-1 border-b border-zinc-800/50">
                                <button
                                    onClick={() => setActiveSubTab('operations')}
                                    className={`px-4 py-1.5 text-[9px] uppercase tracking-wider font-black rounded ${
                                        activeSubTab === 'operations' ? 'bg-zinc-800 text-zinc-100 border border-zinc-700/20' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                                >
                                    Operational Stream
                                </button>
                                <button
                                    onClick={() => setActiveSubTab('explorer')}
                                    className={`px-4 py-1.5 text-[9px] uppercase tracking-wider font-black rounded ${
                                        activeSubTab === 'explorer' ? 'bg-zinc-800 text-zinc-100 border border-zinc-700/20' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                                >
                                    Session Explorer
                                </button>
                                <button
                                    onClick={() => setActiveSubTab('audit')}
                                    className={`px-4 py-1.5 text-[9px] uppercase tracking-wider font-black rounded ${
                                        activeSubTab === 'audit' ? 'bg-zinc-800 text-zinc-100 border border-zinc-700/20' : 'text-zinc-500 hover:text-zinc-300'
                                    }`}
                                >
                                    CoA Actions Audit
                                </button>
                            </div>
                            
                            <div className="flex-1 overflow-auto">
                                {activeSubTab === 'operations' && (
                                    <SessionMonitor title="Real-time Operational Stream" />
                                )}
                                {activeSubTab === 'explorer' && (
                                    <SessionExplorerPanel />
                                )}
                                {activeSubTab === 'audit' && (
                                    <CoAAuditLog />
                                )}
                            </div>
                        </div>
                    )}

                    {mainTab === 'history' && (
                        <DataTable
                            title="Historical Session Logs"
                            data={accRecords.map(r => ({ ...r, id: r.id }))}
                            columns={accountingColumns}
                            loading={loading}
                            onRefresh={fetchAccounting}
                        />
                    )}

                    {mainTab === 'auth' && (
                        <DataTable
                            title="RADIUS Authentication Log Audit"
                            data={authRecords.map(l => ({ ...l, id: l.id }))}
                            columns={authColumns}
                            loading={loading}
                            onRefresh={fetchAuthLogs}
                        />
                    )}

                    {mainTab === 'devices' && (
                        <DataTable
                            title="Hardware Device Inventory Registry"
                            data={devices}
                            columns={deviceColumns}
                            loading={devicesLoading}
                            onRefresh={fetchDevices}
                        />
                    )}

                </div>
            </main>
        </div>
    );
}
