'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Hotspot Overview Dashboard
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Central monitoring hub for Hotspot services with live operational data.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
    Activity,
    ArrowDownRight,
    ArrowUpRight,
    ChevronRight,
    ClipboardList,
    Plus,
    RefreshCw,
    Router,
    ShieldCheck,
    Ticket,
    Users,
    Wifi,
    History,
} from 'lucide-react';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';


import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { useToast } from '@/context/ToastContext';
import {
    getHotspotStats,
    getMacBindings,
    getPortalConfig,
    getVoucherBatches,
    reconcileRouterOSUsers,
    getHotspotIdentities,
    getHotspotDevices,
    type MacBinding,
    type PortalConfig,
    type RouterOSReconcileResult,
    type VoucherBatch,
    type HotspotIdentity,
    type HotspotDevice,
} from '@/services/hotspotApi';

interface HotspotStats {
    active_sessions: number;
    vouchers_used_today: number;
    unique_devices: number;
    throughput_down: number;
    throughput_up: number;
    total_users: number;
}

// No local exports needed

export default function HotspotDashboard() {
    const router = useRouter();
    const { showError, showSuccess } = useToast();
    const [stats, setStats] = useState<HotspotStats | null>(null);
    const [portalConfig, setPortalConfig] = useState<PortalConfig | null>(null);
    const [voucherBatches, setVoucherBatches] = useState<VoucherBatch[]>([]);
    const [macBindings, setMacBindings] = useState<MacBinding[]>([]);
    const [identities, setIdentities] = useState<HotspotIdentity[]>([]);
    const [devices, setDevices] = useState<HotspotDevice[]>([]);
    const [routerSync, setRouterSync] = useState<RouterOSReconcileResult | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRouterSyncing, setIsRouterSyncing] = useState(false);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [hotspotData, portalData, batchesData, macBindingsData, identityData, deviceData] = await Promise.all([
                getHotspotStats(),
                getPortalConfig().catch(() => null),
                getVoucherBatches().catch(() => []),
                getMacBindings().catch(() => []),
                getHotspotIdentities({ limit: 5 }).catch(() => ({ items: [], total: 0 })),
                getHotspotDevices({ limit: 5 }).catch(() => ({ items: [], total: 0 })),
            ]);

            setStats({
                active_sessions: hotspotData.active_sessions || 0,
                vouchers_used_today: hotspotData.vouchers_used_today || 0,
                unique_devices: hotspotData.unique_devices || 0,
                throughput_down: hotspotData.throughput_down || 0,
                throughput_up: hotspotData.throughput_up || 0,
                total_users: hotspotData.total_users || 0,
            });
            setPortalConfig(portalData);
            setVoucherBatches(batchesData);
            setMacBindings(macBindingsData);
            setIdentities(identityData.items);
            setDevices(deviceData.items);
        } catch (error) {
            console.error('Hotspot stats load failed', error);
            showError('Data Error', 'Failed to synchronize hotspot telemetry from Radius engine.');
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    const handleRouterSync = useCallback(async () => {
        setIsRouterSyncing(true);
        try {
            const result = await reconcileRouterOSUsers();
            setRouterSync(result);
            showSuccess(
                'RouterOS Reconciled',
                `Missing on router: ${result.missing_on_router.length}, orphan on router: ${result.orphan_on_router.length}`,
            );
        } catch (error) {
            showError('Sync Failed', (error as Error).message);
        } finally {
            setIsRouterSyncing(false);
        }
    }, [showError, showSuccess]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => void fetchData(), 30000);
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [fetchData]);

    const portalMethods = useMemo(() => {
        const methods = [
            portalConfig?.voucher_login_enabled ? 'Voucher' : null,
            portalConfig?.social_login_enabled ? 'Social' : null,
        ];
        return methods.filter(Boolean) as string[];
    }, [portalConfig]);

    const portalHealthScore = useMemo(() => {
        if (!portalConfig) return 0;
        return [portalConfig.voucher_login_enabled, portalConfig.social_login_enabled, Boolean(portalConfig.name)].filter(Boolean).length;
    }, [portalConfig]);

    return (
        <PageContainer>
            <PageHeader
                title="Hotspot Intelligence"
                subtitle="Real-time operations management for captive portal, voucher orchestration, and wireless access services."
                icon={Wifi}
                breadcrumbs={[{ label: 'Services' }, { label: 'Hotspot' }]}
                actions={
                    <div className="flex flex-wrap gap-3">
                        <Button variant="secondary" leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />} onClick={fetchData}>
                            Sync
                        </Button>
                        <Button variant="default" leftIcon={<Plus className="w-4 h-4" />} onClick={() => router.push('/hotspot/vouchers')}>
                            Generate Vouchers
                        </Button>
                        <Button variant="outline" leftIcon={<Router className="w-4 h-4" />} onClick={handleRouterSync} isLoading={isRouterSyncing}>
                            Check RouterOS
                        </Button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 mb-6">
                <MetricCard
                    title="Live Sessions"
                    value={stats?.active_sessions?.toLocaleString() || '0'}
                    icon={<Users className="w-5 h-5 text-blue-500" />}
                    trend={{ value: 12, isPositive: true }}
                    loading={isLoading}
                />
                <MetricCard
                    title="Vouchers Today"
                    value={stats?.vouchers_used_today?.toLocaleString() || '0'}
                    icon={<Ticket className="w-5 h-5 text-emerald-400" />}
                    trend={{ value: 8, isPositive: true }}
                    loading={isLoading}
                />
                <MetricCard
                    title="Unique Devices"
                    value={stats?.unique_devices?.toLocaleString() || '0'}
                    icon={<Activity className="w-5 h-5 text-amber-400" />}
                    loading={isLoading}
                    onClick={() => router.push('/hotspot/devices')}
                />
                <MetricCard
                    title="Total Users"
                    value={stats?.total_users?.toLocaleString() || '0'}
                    icon={<ShieldCheck className="w-5 h-5 text-cyan-400" />}
                    loading={isLoading}
                />
                <MetricCard
                    title="Portal Health"
                    value={portalHealthScore.toString()}
                    icon={<ClipboardList className="w-5 h-5 text-indigo-400" />}
                    subValue={portalConfig?.name || 'Portal config unavailable'}
                    loading={isLoading}
                />
                <MetricCard
                    title="MAC Bindings"
                    value={macBindings.length.toString()}
                    icon={<Activity className="w-5 h-5 text-fuchsia-400" />}
                    subValue="Device trust rules"
                    loading={isLoading}
                />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
                <Card className="xl:col-span-2 p-6 overflow-hidden relative group bg-surface-1 border-border/50">
                    <div className="flex items-center justify-between mb-6 gap-4">
                        <div>
                            <h3 className="font-bold flex items-center gap-2 text-foreground">
                                <Activity className="w-5 h-5 text-blue-500" />
                                Operational Pulse
                            </h3>
                            <p className="text-xs text-foreground-muted mt-1">Live throughput, portal state, and policy coverage.</p>
                        </div>
                        <Badge variant={portalMethods.length > 0 ? 'success' : 'warning'} className="text-[9px] py-0 px-2 h-5 uppercase tracking-wider">
                            {portalMethods.length > 0 ? portalMethods.join(' + ') : 'Portal disabled'}
                        </Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-[rgba(6,182,212,0.05)] border border-[rgba(6,182,212,0.12)]">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-blue-500/70">Global Throughput</p>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className="text-2xl font-black text-white">{stats?.throughput_down.toFixed(1) || '0.0'}</span>
                                <span className="text-xs font-bold text-foreground-muted">Mbps down</span>
                            </div>
                            <div className="mt-1 flex items-baseline gap-2 text-sm font-bold text-foreground-muted">
                                <ArrowUpRight className="w-4 h-4 text-blue-500" />
                                <span>{stats?.throughput_up.toFixed(1) || '0.0'} Mbps up</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-xl bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.12)]">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-emerald-400/80">Portal Overview</p>
                            <div className="mt-2 space-y-2 text-sm text-foreground-muted">
                                <p className="font-bold text-foreground">{portalConfig?.name || 'Portal configuration unavailable'}</p>
                                <p>Methods: {portalMethods.length > 0 ? portalMethods.join(', ') : 'none enabled'}</p>
                                <p>Session timeout: {portalConfig ? `${portalConfig.session_timeout_hours || 0}h` : 'n/a'}</p>
                            </div>
                        </div>

                        <div className="p-4 rounded-xl bg-[rgba(245,158,11,0.05)] border border-[rgba(245,158,11,0.12)]">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-amber-400/80">Voucher Control</p>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className="text-2xl font-black text-white">{voucherBatches.length}</span>
                                <span className="text-xs font-bold text-foreground-muted">generated batches</span>
                            </div>
                            <p className="mt-1 text-sm text-foreground-muted">Generate, inspect, and print voucher sets from the operational console.</p>
                        </div>

                        <div className="p-4 rounded-xl bg-[rgba(168,85,247,0.05)] border border-[rgba(168,85,247,0.12)]">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-fuchsia-400/80">RouterOS Drift</p>
                            <div className="mt-2 flex items-center gap-3 flex-wrap">
                                <span className="text-sm font-bold text-foreground">Missing</span>
                                <Badge variant="destructive" className="text-[9px] py-0 px-2 h-5">{routerSync?.missing_on_router.length ?? 0}</Badge>
                                <span className="text-sm font-bold text-foreground">Orphan</span>
                                <Badge variant="secondary" className="text-[9px] py-0 px-2 h-5">{routerSync?.orphan_on_router.length ?? 0}</Badge>
                            </div>
                            <p className="mt-2 text-sm text-foreground-muted">Compare RouterOS user state against the hotspot database and reconcile drift on demand.</p>
                        </div>
                    </div>
                </Card>

                <Card className="p-6 overflow-hidden relative group bg-surface-1 border-border/50">
                    <div className="flex items-center justify-between mb-4 gap-4">
                        <h3 className="font-bold flex items-center gap-2 text-foreground">
                            <Router className="w-5 h-5 text-blue-500" />
                            RouterOS Compliance
                        </h3>
                        <Button variant="outline" size="sm" onClick={handleRouterSync} isLoading={isRouterSyncing} className="h-8 text-xs">
                            Reconcile
                        </Button>
                    </div>

                    <div className="space-y-3 text-sm">
                        <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                            <span className="text-foreground-muted">MAC bindings</span>
                            <span className="font-bold text-foreground">{macBindings.length}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                            <span className="text-foreground-muted">Voucher batches</span>
                            <span className="font-bold text-foreground">{voucherBatches.length}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                            <span className="text-foreground-muted">Portal methods</span>
                            <span className="font-bold text-foreground">{portalMethods.length}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                            <span className="text-foreground-muted">Voucher login</span>
                            <Badge variant={portalConfig?.voucher_login_enabled ? 'success' : 'warning'} className="text-[9px] py-0 px-2 h-5 uppercase tracking-wider">
                                {portalConfig?.voucher_login_enabled ? 'Enabled' : 'Disabled'}
                            </Badge>
                        </div>
                    </div>

                    {routerSync && (
                        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-foreground-muted">
                            <p className="font-bold text-foreground mb-2">Latest reconciliation</p>
                            <p>Missing on router: {routerSync.missing_on_router.length}</p>
                            <p>Orphan on router: {routerSync.orphan_on_router.length}</p>
                        </div>
                    )}
                </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 p-6 overflow-hidden relative group bg-surface-1 border-border/50">
                    <div className="flex items-center justify-between mb-6">
                        <h3 className="font-bold flex items-center gap-2 text-foreground">
                            <Activity className="w-5 h-5 text-primary" />
                            Throughput Analytics
                        </h3>
                        <div className="flex gap-2">
                            <Badge variant="success" className="animate-pulse">REAL-TIME</Badge>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.1)] flex items-center justify-between group/metric hover:bg-[rgba(16,185,129,0.1)] transition-all">
                            <div>
                                <p className="text-[10px] uppercase font-bold text-[rgba(16,185,129,0.7)] tracking-widest">Global Download</p>
                                <p className="text-2xl font-black text-white">{stats?.throughput_down.toFixed(1) || '0.0'} <span className="text-xs font-bold text-foreground-muted">Mbps</span></p>
                            </div>
                            <ArrowDownRight className="w-8 h-8 text-emerald-500 group-hover/metric:translate-y-1 transition-transform" />
                        </div>
                        <div className="p-4 rounded-xl bg-[rgba(6,182,212,0.05)] border border-[rgba(6,182,212,0.1)] flex items-center justify-between group/metric hover:bg-[rgba(6,182,212,0.1)] transition-all">
                            <div>
                                <p className="text-[10px] uppercase font-bold text-[rgba(6,182,212,0.7)] tracking-widest">Global Upload</p>
                                <p className="text-2xl font-black text-white">{stats?.throughput_up.toFixed(1) || '0.0'} <span className="text-xs font-bold text-foreground-muted">Mbps</span></p>
                            </div>
                            <ArrowUpRight className="w-8 h-8 text-primary group-hover/metric:-translate-y-1 transition-transform" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                        <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.03)] border border-white/5">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-foreground-muted">OAuth Identities</p>
                            <div className="mt-3 space-y-3">
                                {identities.slice(0, 4).map((identity) => (
                                    <div key={identity.id} className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary">
                                                {identity.provider.slice(0, 1).toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-foreground">{identity.username}</p>
                                                <p className="text-[10px] text-foreground-muted">{identity.email}</p>
                                            </div>
                                        </div>
                                        <Badge variant="outline" className="text-[9px] py-0 px-2 h-5">
                                            {identity.total_sessions} sessions
                                        </Badge>
                                    </div>
                                ))}
                                {identities.length === 0 && (
                                    <p className="text-xs text-foreground-muted">No OAuth identities found.</p>
                                )}
                            </div>
                        </div>

                        <div className="p-4 rounded-xl bg-[rgba(255,255,255,0.03)] border border-white/5">
                            <div className="flex items-center justify-between mb-3">
                                <p className="text-[10px] uppercase font-bold tracking-widest text-foreground-muted">Recent Devices</p>
                                <Button variant="ghost" size="sm" className="h-5 text-[9px] px-2 font-bold" onClick={() => router.push('/hotspot/devices')}>
                                    Full List
                                </Button>
                            </div>
                            <div className="mt-3 space-y-3">
                                {devices.slice(0, 4).map((device) => (
                                    <div key={device.id} className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-mono font-bold text-foreground">{device.mac_address}</p>
                                            <p className="text-[10px] text-foreground-muted">{device.vendor || 'Unknown Vendor'}</p>
                                        </div>
                                        <Badge variant={device.is_blocked ? "destructive" : "success"} className="text-[8px] py-0 px-1.5 h-4">
                                            {device.is_blocked ? "BLOCKED" : "TRUSTED"}
                                        </Badge>
                                    </div>
                                ))}
                                {devices.length === 0 && (
                                    <p className="text-xs text-foreground-muted">No devices registered in inventory.</p>
                                )}
                            </div>
                        </div>
                    </div>
                </Card>

                <Card className="p-0 flex flex-col bg-surface-1 border-border/50 overflow-hidden">
                    <div className="p-5 border-b border-border/50 flex items-center justify-between bg-[rgba(0,0,0,0.05)]">
                        <h3 className="font-bold flex items-center gap-2 text-foreground">
                            <History className="w-5 h-5 text-amber-400" />
                            Live Auth Sessions
                        </h3>
                        <Button variant="ghost" size="sm" onClick={() => router.push('/radius/sessions')} className="text-xs h-8 text-foreground-muted hover:text-foreground">View Trace</Button>
                    </div>
                    <ScrollArea className="flex-1 p-3 max-h-[400px]">
                        <SessionMonitor title="Live Auth Sessions" compact showMetrics={false} />
                    </ScrollArea>
                    <div className="p-4 border-t border-border/50 bg-[rgba(0,0,0,0.05)]">
                        <Button
                            variant="outline"
                            className="w-full text-xs gap-2 border-dashed border-[rgba(6,182,212,0.4)] hover:border-primary hover:bg-[rgba(6,182,212,0.1)] text-primary font-bold uppercase tracking-wider"
                            onClick={() => router.push('/hotspot/vouchers')}
                        >
                            Orchestrate Voucher Batch <ChevronRight className="w-3 h-3" />
                        </Button>
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
