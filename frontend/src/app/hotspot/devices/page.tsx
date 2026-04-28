'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Hotspot Device Inventory
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Enterprise-grade MAC registry and tracking for the Hotspot ecosystem.
 */

import React, { useState, useCallback, useEffect } from 'react';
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
} from '@/services/hotspotApi';
import { formatTimestamp } from '@/lib/formatters';
import { useToast } from '@/context/ToastContext';
import { 
    Laptop, 
    Smartphone, 
    Monitor, 
    ShieldCheck, 
    ShieldAlert, 
    RefreshCw, 
    Search,
    Trash2,
    Ban,
    User,
    Activity
} from 'lucide-react';
import { motion } from 'framer-motion';

export default function HotspotDevicesPage() {
    const [devices, setDevices] = useState<HotspotDevice[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [params, setParams] = useState({
        q: '',
        limit: 50,
        offset: 0
    });

    const { showError, showSuccess } = useToast();

    const fetchDevices = useCallback(async () => {
        setLoading(true);
        try {
            const res = await getHotspotDevices(params);
            setDevices(res.items);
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

    const handleToggleBlock = async (device: HotspotDevice) => {
        try {
            await updateHotspotDevice(device.id, { is_blocked: !device.is_blocked });
            showSuccess("Updated", `${device.mac_address} status updated.`);
            fetchDevices();
        } catch {
            showError("Update Failed", "Could not change device status.");
        }
    };

    const handleDelete = async (device: HotspotDevice) => {
        if (!confirm(`Are you sure you want to purge ${device.mac_address} from history?`)) return;
        try {
            await deleteHotspotDevice(device.id);
            showSuccess("Deleted", "Device record removed.");
            fetchDevices();
        } catch {
            showError("Delete Failed", "Could not remove device record.");
        }
    };

    const columns: Column<HotspotDevice>[] = [
        {
            header: 'MAC Address',
            cell: (d) => (
                <div className="flex flex-col">
                    <span className="font-mono text-sm font-bold text-foreground">{d.mac_address}</span>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-widest">{d.vendor || 'Unknown Vendor'}</span>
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
                <div className="flex items-center gap-2">
                    {d.is_blocked ? (
                        <Badge variant="destructive" className="flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" /> BLOCKED
                        </Badge>
                    ) : (
                        <Badge variant="success" className="flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> WHITELISTED
                        </Badge>
                    )}
                </div>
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
                    subtitle="Enterprise MAC tracking, vendor identification, and access control for the hotspot ecosystem."
                    icon={Laptop}
                    actions={
                        <Button variant="default" size="sm" onClick={fetchDevices} isLoading={loading}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Sync Registry
                        </Button>
                    }
                />

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <MetricCard title="Total Devices" value={total.toString()} icon={<Activity className="w-5 h-5 text-primary" />} />
                    <MetricCard title="Smartphones" value="342" icon={<Smartphone className="w-5 h-5 text-emerald-400" />} />
                    <MetricCard title="Tablets" value="89" icon={<Monitor className="w-5 h-5 text-amber-400" />} />
                    <MetricCard title="Blocked" value={devices.filter(d => d.is_blocked).length.toString()} icon={<ShieldAlert className="w-5 h-5 text-danger" />} />
                </div>

                <FilterBar>
                    <div className="flex flex-wrap gap-4 w-full">
                        <div className="relative group flex-1 min-w-[240px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input
                                placeholder="Search by MAC, hostname, or vendor..."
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
