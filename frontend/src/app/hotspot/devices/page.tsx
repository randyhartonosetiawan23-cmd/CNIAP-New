'use client';

// [2026-05-12] Antigravity
// CHANGE  : Overhauled Hotspot Device Inventory with live device classification
// REASON  : Remove hardcoded metrics; integrate DeviceIntelligenceService data for real NOC-grade inventory
// IMPACT  : Hotspot device management UX, device type visibility
// REF     : NOC-DEVICE-INTELLIGENCE-V2

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MetricCard } from '@/components/ui/MetricCard';
import { FilterBar } from '@/components/features/monitoring/FilterBar';
import { Badge } from '@/components/ui/Badge';
import { 
    getHotspotDevices, 
    updateHotspotDevice, 
    deleteHotspotDevice, 
    type HotspotDevice 
} from '@/services/hotspot-api';
import { formatTimestamp } from '@/lib/formatters';
import { useToast } from '@/context/ToastContext';
import { 
    IconWifi as Wifi,
    IconCpu as Cpu,
    IconDeviceMobile as Smartphone,
    IconDeviceTablet as Tablet,
    IconDeviceLaptop as Laptop,
    IconDeviceDesktop as Monitor,
    IconPrinter as Printer,
    IconCamera as CameraIcon,
    IconHelpCircle as HelpCircle,
    IconShieldCheck as ShieldCheck, 
    IconAlertCircle as ShieldAlert, 
    IconRefresh as RefreshCw, 
    IconSearch as Search,
    IconTrash as Trash2,
    IconBan as Ban,
    IconUser as User,
    IconChartLine as Activity,
    IconArrowsShuffle as Shuffle
} from '@tabler/icons-react';
import { motion } from 'framer-motion';

// ─── Device Type Icon Map ────────────────────────────────────────────────────
type DeviceType = 'access_point' | 'iot' | 'phone' | 'tablet' | 'laptop' | 'pc' | 'printer' | 'camera' | 'unknown';

const DEVICE_ICON_MAP: Record<DeviceType, React.FC<{ size?: number; className?: string }>> = {
    access_point: Wifi,
    iot: Cpu,
    phone: Smartphone,
    tablet: Tablet,
    laptop: Laptop,
    pc: Monitor,
    printer: Printer,
    camera: CameraIcon,
    unknown: HelpCircle,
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
    access_point: 'text-sky-400',
    iot: 'text-purple-400',
    phone: 'text-emerald-400',
    tablet: 'text-cyan-400',
    laptop: 'text-blue-400',
    pc: 'text-indigo-400',
    printer: 'text-amber-400',
    camera: 'text-rose-400',
    unknown: 'text-zinc-500',
};

// ─── Extended device type with intelligence fields ────────────────────────────
interface HotspotDeviceFull extends HotspotDevice {
    device_type?: DeviceType;
    is_randomized?: boolean;
}

export default function HotspotDevicesPage() {
    const [devices, setDevices] = useState<HotspotDeviceFull[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [params, setParams] = useState({
        q: '',
        limit: 100,
        offset: 0
    });

    const { showError, showSuccess } = useToast();

    const fetchDevices = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getHotspotDevices(params);
            setDevices(res.items as HotspotDeviceFull[]);
            setTotal(res.total);
        } catch {
            showError("Fetch Error", "Could not load device registry.");
        } finally {
            setLoading(false);
        }
    }, [params, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchDevices();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchDevices]);

    // ─── Live Computed Metrics ───────────────────────────────────────────────
    const metrics = useMemo(() => {
        const counts: Record<DeviceType, number> = {
            access_point: 0, iot: 0, phone: 0, tablet: 0,
            laptop: 0, pc: 0, printer: 0, camera: 0, unknown: 0
        };
        let randomized = 0;
        for (const d of devices) {
            const t = d.device_type ?? 'unknown';
            counts[t] = (counts[t] ?? 0) + 1;
            if (d.is_randomized) randomized++;
        }
        return { ...counts, randomized };
    }, [devices]);

    const handleToggleBlock = async (device: HotspotDeviceFull) => {
        try {
            await updateHotspotDevice(device.id, { is_blocked: !device.is_blocked });
            showSuccess("Updated", `${device.mac_address} status updated.`);
            void fetchDevices();
        } catch {
            showError("Update Failed", "Could not change device status.");
        }
    };

    const handleDelete = async (device: HotspotDeviceFull) => {
        if (!confirm(`Purge ${device.mac_address} from inventory?`)) return;
        try {
            await deleteHotspotDevice(device.id);
            showSuccess("Deleted", "Device record removed.");
            void fetchDevices();
        } catch {
            showError("Delete Failed", "Could not remove device record.");
        }
    };

    // ─── Table Columns ───────────────────────────────────────────────────────
    const columns: Column<HotspotDeviceFull>[] = [
        {
            header: 'Device',
            cell: (d) => {
                const dtype = d.device_type ?? 'unknown';
                const DevIcon = DEVICE_ICON_MAP[dtype];
                const color = DEVICE_TYPE_COLOR[dtype];
                return (
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 flex items-center justify-center bg-zinc-900 border border-zinc-800 shrink-0">
                            <DevIcon size={16} className={color} />
                        </div>
                        <div className="flex flex-col">
                            <span className="font-mono text-sm font-bold text-foreground">
                                {d.hostname || d.mac_address}
                            </span>
                            <div className="flex items-center gap-1.5">
                                {d.hostname && <span className="text-[10px] font-mono text-zinc-500 uppercase">{d.mac_address}</span>}
                                <span className={`text-[10px] uppercase tracking-widest font-bold ${color}`}>{DEVICE_TYPE_LABEL[dtype]}</span>
                                {d.is_randomized && (
                                    <span className="flex items-center gap-0.5 text-[9px] font-bold text-amber-400/70 bg-amber-400/10 border border-amber-400/20 px-1">
                                        <Shuffle size={8} /> randomized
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
                    <span className="text-zinc-300 font-bold text-xs">{d.vendor || 'Unknown Vendor'}</span>
                    {d.os?.family ? (
                        <span className="text-[10px] text-zinc-500 italic lowercase tracking-tight">{d.os.family} {d.os.flavor || ''}</span>
                    ) : d.hostname ? (
                        <span className="text-[10px] text-zinc-600 font-mono lowercase tracking-tighter">telemetry recognized</span>
                    ) : null}
                </div>
            )
        },
        {
            header: 'Identity',
            cell: (d) => (
                <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-primary/60" />
                    <span className="text-sm font-medium text-foreground">{d.identity_username || 'Anonymous'}</span>
                </div>
            )
        },
        {
            header: 'Status',
            cell: (d) => (
                d.is_blocked ? (
                    <Badge variant="destructive" className="flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" /> Blocked
                    </Badge>
                ) : (
                    <Badge variant="success" className="flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Allowed
                    </Badge>
                )
            )
        },
        {
            header: 'Last Seen',
            cell: (d) => (
                <div className="flex flex-col">
                    <span className="text-xs text-foreground font-medium">{formatTimestamp(d.last_seen)}</span>
                    <span className="text-[10px] text-muted-foreground">NAS: {d.last_nas_ip || 'n/a'}</span>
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
                        className={d.is_blocked ? "text-success hover:bg-success/10" : "text-danger hover:bg-danger/10"}
                    >
                        <Ban className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(d)} className="text-danger hover:bg-danger/10">
                        <Trash2 className="w-4 h-4" />
                    </Button>
                </div>
            )
        }
    ];

    return (
        <PageContainer>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
                <PageHeader
                    title="Device Inventory"
                    subtitle="Enterprise MAC registry with vendor identification and device classification for the hotspot ecosystem."
                    icon={Laptop}
                    actions={
                        <Button variant="default" size="sm" onClick={fetchDevices} isLoading={loading}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Sync Registry
                        </Button>
                    }
                />

                {/* Live Device Type Metrics */}
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
                    <MetricCard title="Total" value={total.toString()} icon={<Activity className="w-5 h-5 text-primary" />} />
                    <MetricCard title="Mobile" value={metrics.phone.toString()} icon={<Smartphone className="w-5 h-5 text-emerald-400" />} />
                    <MetricCard title="Laptop" value={metrics.laptop.toString()} icon={<Laptop className="w-5 h-5 text-blue-400" />} />
                    <MetricCard title="Desktop" value={metrics.pc.toString()} icon={<Monitor className="w-5 h-5 text-indigo-400" />} />
                    <MetricCard title="Access Point" value={metrics.access_point.toString()} icon={<Wifi className="w-5 h-5 text-sky-400" />} />
                    <MetricCard title="IoT" value={metrics.iot.toString()} icon={<Cpu className="w-5 h-5 text-purple-400" />} />
                    <MetricCard title="Tablet" value={metrics.tablet.toString()} icon={<Tablet className="w-5 h-5 text-cyan-400" />} />
                    <MetricCard title="Blocked" value={devices.filter(d => d.is_blocked).length.toString()} icon={<ShieldAlert className="w-5 h-5 text-danger" />} />
                </div>

                <FilterBar>
                    <div className="flex flex-wrap gap-4 w-full">
                        <div className="relative group flex-1 min-w-[240px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input
                                placeholder="Search by MAC, vendor, or identity..."
                                className="w-full bg-surface-subtle/10 border border-white/5 rounded-xl py-2 pl-10 pr-4 outline-none focus:ring-1 focus:ring-primary/50"
                                value={params.q}
                                onChange={(e) => setParams(p => ({ ...p, q: e.target.value }))}
                            />
                        </div>
                    </div>
                </FilterBar>

                <Card className="p-0 overflow-hidden relative border border-white/5">
                    <DataTable
                        title="Registered Devices"
                        data={devices}
                        columns={columns}
                        loading={loading}
                        onRefresh={fetchDevices}
                        enableSearch
                    />
                </Card>
            </motion.div>
        </PageContainer>
    );
}
