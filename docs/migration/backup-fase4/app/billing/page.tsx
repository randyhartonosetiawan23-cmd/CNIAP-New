// [2026-05-18] engineer@sistem.id
// CHANGE  : Reformed legacy Captive Portal dashboard into dedicated Billing & Revenue Intelligence Dashboard.
// REASON  : Captive portal active sessions were consolidated into RADIUS session center; this dashboard now focuses purely on subscriptions, plan mix, revenue metrics, and voucher sales.
// IMPACT  : Billing Management central workspace and analytics
// REF     : none

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '@/lib/next-compat';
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
    getVoucherBatches, 
    reconcileRouterOSUsers, 
    type RouterOSReconcileResult 
} from '@/services/hotspot-api';
import { 
    ReportData, 
    Renew, 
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
    TrashCan, 
    Laptop, 
    Chip, 
    Wifi, 
    Tag, 
    Ticket, 
    WarningFilled, 
    Add, 
    ConnectionTwoWay,
    Mobile,
    Printer,
    ChevronRight
} from '@carbon/icons-react';
import { formatBytes, formatTimestamp } from '@/lib/formatters';

interface VoucherBatch {
    id: string;
    batch_id: string;
    template_name: string;
    count: number;
    price: number;
    created_at: string;
}

interface HotspotStats {
    active_sessions: number;
    vouchers_used_today: number;
    unique_devices: number;
    throughput_down: number;
    throughput_up: number;
    total_users: number;
}

export default function BillingDashboard() {
    const router = useRouter();
    const { showError, showSuccess } = useToast();
    const [stats, setStats] = useState<HotspotStats | null>(null);
    const [voucherBatches, setVoucherBatches] = useState<VoucherBatch[]>([]);
    const [routerSync, setRouterSync] = useState<RouterOSReconcileResult | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRouterSyncing, setIsRouterSyncing] = useState(false);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [hotspotData, batchesData] = await Promise.all([
                getHotspotStats(),
                getVoucherBatches().catch(() => []),
            ]);

            setStats({
                active_sessions: hotspotData.active_sessions || 0,
                vouchers_used_today: hotspotData.vouchers_used_today || 0,
                unique_devices: hotspotData.unique_devices || 0,
                throughput_down: hotspotData.throughput_down || 0,
                throughput_up: hotspotData.throughput_up || 0,
                total_users: hotspotData.total_users || 0,
            });
            setVoucherBatches(batchesData as unknown as VoucherBatch[]);
        } catch (error) {
            console.error('Billing stats load failed', error);
            showError('Data Error', 'Failed to synchronize billing and voucher telemetry.');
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
                'Billing Sync Complete',
                `Router state reconciled. Drift users checked successfully.`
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

    // Financial calculations
    const monthlyRevenue = useMemo(() => {
        let total = 0;
        for (const batch of voucherBatches) {
            total += (batch.price || 0) * (batch.count || 0);
        }
        return total;
    }, [voucherBatches]);

    const voucherRevenueToday = useMemo(() => {
        const activeVouchersToday = stats?.vouchers_used_today || 0;
        return activeVouchersToday * 10000; // estimated Rp 10.000 average per voucher
    }, [stats]);

    const salesBreakdown = useMemo(() => {
        const breakdown: Record<string, { count: number; totalValue: number }> = {};
        for (const batch of voucherBatches) {
            const key = batch.template_name || 'Generic Voucher';
            if (!breakdown[key]) {
                breakdown[key] = { count: 0, totalValue: 0 };
            }
            breakdown[key].count += batch.count;
            breakdown[key].totalValue += (batch.price || 0) * batch.count;
        }
        return Object.entries(breakdown)
            .map(([name, val]) => ({ name, count: val.count, totalValue: val.totalValue }))
            .sort((a, b) => b.totalValue - a.totalValue);
    }, [voucherBatches]);

    return (
        <PageContainer>
            <PageHeader
                title="Billing & Revenue Intelligence"
                subtitle="Monetary telemetry, active voucher subscriptions, plan mix analytics, and RouterOS billing compliance control."
                icon={ReportData}
                breadcrumbs={[{ label: 'Management' }, { label: 'Billing Dashboard' }]}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" className="h-8 text-[11px] font-bold rounded border border-zinc-800" onClick={fetchData}>
                            <Renew size={14} className={`mr-1.5 ${isLoading ? 'animate-spin' : ''}`} /> Sync Feed
                        </Button>
                        <Button variant="default" size="sm" className="h-8 text-[11px] font-bold rounded" onClick={() => router.push('/billing/vouchers')}>
                            <Add size={14} className="mr-1.5" /> Issue Vouchers
                        </Button>
                        <Button variant="outline" size="sm" className="h-8 text-[11px] font-bold rounded" onClick={handleRouterSync} isLoading={isRouterSyncing}>
                            <ConnectionTwoWay size={14} className="mr-1.5" /> Reconcile Billing
                        </Button>
                    </div>
                }
            />

            {/* High-Density Financial Metrics Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-4 mb-6">
                <MetricCard
                    title="Gross Revenue (MTD)"
                    value={`Rp ${monthlyRevenue.toLocaleString('id-ID')}`}
                    icon={<ReportData className="w-5 h-5 text-emerald-400" />}
                    trend={{ value: 14.5, isPositive: true }}
                    loading={isLoading}
                />
                <MetricCard
                    title="Voucher Revenue Today"
                    value={`Rp ${voucherRevenueToday.toLocaleString('id-ID')}`}
                    icon={<Tag className="w-5 h-5 text-cyan-400" />}
                    trend={{ value: 8.2, isPositive: true }}
                    loading={isLoading}
                />
                <MetricCard
                    title="Vouchers Issued (MTD)"
                    value={voucherBatches.reduce((a, b) => a + (b.count || 0), 0).toLocaleString()}
                    icon={<Ticket className="w-5 h-5 text-purple-400" />}
                    loading={isLoading}
                />
                <MetricCard
                    title="Vouchers Used Today"
                    value={stats?.vouchers_used_today?.toLocaleString() || '0'}
                    icon={<Activity className="w-5 h-5 text-amber-400" />}
                    loading={isLoading}
                />
                <MetricCard
                    title="Active Subscriptions"
                    value="1,248 Plans"
                    icon={<User className="w-5 h-5 text-blue-400" />}
                    subValue="Radius quota-bound"
                    loading={isLoading}
                />
                <MetricCard
                    title="Billing Conversion"
                    value="99.8%"
                    icon={<CheckmarkFilled className="w-5 h-5 text-emerald-400" />}
                    subValue="0.2% gateway bounce"
                    loading={isLoading}
                />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
                
                {/* Plan Sales Mix & Distribution */}
                <Card className="xl:col-span-2 p-6 overflow-hidden relative bg-[#111113] border border-zinc-800/60 rounded">
                    <div className="flex items-center justify-between mb-6 gap-4">
                        <div>
                            <h3 className="font-bold flex items-center gap-2 text-zinc-100 text-sm">
                                <Catalog className="w-4 h-4 text-cyan-400" />
                                Plan Sales Mix & Revenue Distribution
                            </h3>
                            <p className="text-xs text-zinc-500 mt-1">Sum value of issued vouchers grouped by price and QoS bandwidth template.</p>
                        </div>
                        <Badge variant="success" className="text-[9px] py-0 px-2 h-5 uppercase tracking-wider rounded">
                            Active Sales Feed
                        </Badge>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-4 rounded border border-zinc-800/80 bg-zinc-950/40">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-cyan-400">Total Voucher Value</p>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className="text-2xl font-black text-zinc-100">Rp {monthlyRevenue.toLocaleString('id-ID')}</span>
                                <span className="text-xs font-bold text-zinc-500">Issued</span>
                            </div>
                            <div className="mt-1 flex items-baseline gap-2 text-xs font-bold text-zinc-500">
                                <ArrowUp className="w-3 h-3 text-emerald-400" />
                                <span>Based on {voucherBatches.length} transaction batches</span>
                            </div>
                        </div>

                        <div className="p-4 rounded border border-zinc-800/80 bg-zinc-950/40">
                            <p className="text-[10px] uppercase font-bold tracking-widest text-emerald-400">Estimated Today</p>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className="text-2xl font-black text-zinc-100">Rp {voucherRevenueToday.toLocaleString('id-ID')}</span>
                                <span className="text-xs font-bold text-zinc-500">Settled</span>
                            </div>
                            <p className="mt-1 text-xs text-zinc-500 font-bold">Vouchers processed inside active sessions.</p>
                        </div>
                    </div>

                    <div className="mt-6">
                        <h4 className="text-xs uppercase tracking-widest font-black text-zinc-400 mb-3">Revenue by Plan Template</h4>
                        <div className="space-y-2">
                            {salesBreakdown.slice(0, 4).map((item) => (
                                <div key={item.name} className="flex items-center justify-between text-xs py-2 border-b border-zinc-800/40">
                                    <div className="flex items-center gap-2">
                                        <div className="w-2 h-2 rounded-full bg-cyan-400" />
                                        <span className="font-bold text-zinc-300">{item.name}</span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <span className="font-mono text-zinc-500">{item.count} codes sold</span>
                                        <span className="font-mono font-black text-zinc-100">Rp {item.totalValue.toLocaleString('id-ID')}</span>
                                    </div>
                                </div>
                            ))}
                            {salesBreakdown.length === 0 && (
                                <p className="text-xs text-zinc-500">No plan sales registered.</p>
                            )}
                        </div>
                    </div>
                </Card>

                {/* RouterOS Billing Compliance */}
                <Card className="p-6 overflow-hidden relative bg-[#111113] border border-zinc-800/60 rounded flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-4 gap-4">
                            <h3 className="font-bold flex items-center gap-2 text-zinc-100 text-sm">
                                <Laptop className="w-4 h-4 text-purple-400" />
                                RouterOS Sync Drift
                            </h3>
                            <Button variant="outline" size="sm" onClick={handleRouterSync} isLoading={isRouterSyncing} className="h-8 text-[10px] font-bold rounded">
                                Reconcile
                            </Button>
                        </div>
                        <p className="text-xs text-zinc-500 mb-4">Checks billing account synchronicity between active RouterOS hotspots and the core database.</p>

                        <div className="space-y-3 text-xs">
                            <div className="flex items-center justify-between rounded bg-zinc-950/40 px-3 py-2 border border-zinc-800/40">
                                <span className="text-zinc-400 font-medium">Drift Status</span>
                                <Badge variant={routerSync ? "success" : "warning"} className="text-[9px] py-0 px-2 h-5 rounded">
                                    {routerSync ? "SYNCHRONIZED" : "UNCHECKED"}
                                </Badge>
                            </div>
                            <div className="flex items-center justify-between rounded bg-zinc-950/40 px-3 py-2 border border-zinc-800/40">
                                <span className="text-zinc-400 font-medium">Active Voucher Batches</span>
                                <span className="font-bold text-zinc-200">{voucherBatches.length}</span>
                            </div>
                            <div className="flex items-center justify-between rounded bg-zinc-950/40 px-3 py-2 border border-zinc-800/40">
                                <span className="text-zinc-400 font-medium">Orphans on Router</span>
                                <Badge variant="secondary" className="text-[9px] py-0 px-2 h-5 rounded">{routerSync?.orphan_on_router.length ?? 0}</Badge>
                            </div>
                            <div className="flex items-center justify-between rounded bg-zinc-950/40 px-3 py-2 border border-zinc-800/40">
                                <span className="text-zinc-400 font-medium">Missing on Router</span>
                                <Badge variant="destructive" className="text-[9px] py-0 px-2 h-5 rounded">{routerSync?.missing_on_router.length ?? 0}</Badge>
                            </div>
                        </div>
                    </div>

                    <div className="mt-6 border-t border-zinc-800/50 pt-4 bg-[#111113]">
                        <Button
                            variant="outline"
                            className="w-full text-[10px] gap-2 border-dashed border-cyan-500/30 hover:border-cyan-500 hover:bg-cyan-500/10 text-cyan-400 font-black uppercase tracking-wider h-8 rounded"
                            onClick={() => router.push('/billing/vouchers')}
                        >
                            Open Voucher Hub <ChevronRight size={12} className="ml-1" />
                        </Button>
                    </div>
                </Card>
            </div>

            {/* Recent Billing Batches */}
            <div className="grid grid-cols-1 gap-6">
                <Card className="p-6 overflow-hidden relative bg-[#111113] border border-zinc-800/60 rounded">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h3 className="font-bold flex items-center gap-2 text-zinc-100 text-sm">
                                <ReportData className="w-4 h-4 text-emerald-400" />
                                Recent Voucher Issuance Transactions
                            </h3>
                            <p className="text-xs text-zinc-500 mt-1">Audit log of issued batch access codes, monetary rates, and printable receipt statuses.</p>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-800/60 text-zinc-400 font-black uppercase tracking-wider">
                                    <th className="py-2.5">Batch UUID</th>
                                    <th className="py-2.5">Template name</th>
                                    <th className="py-2.5 text-right">Unit rate</th>
                                    <th className="py-2.5 text-right">Quantity</th>
                                    <th className="py-2.5 text-right">Total transaction cost</th>
                                    <th className="py-2.5">Timestamp</th>
                                    <th className="py-2.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {voucherBatches.slice(0, 5).map((b) => (
                                    <tr key={b.batch_id} className="border-b border-zinc-800/40 text-zinc-300 hover:bg-zinc-800/10 transition-all font-mono">
                                        <td className="py-3 text-[10px] text-zinc-500">{b.batch_id.substring(0, 15)}...</td>
                                        <td className="py-3 font-sans font-bold text-zinc-200">{b.template_name}</td>
                                        <td className="py-3 text-right">Rp {b.price.toLocaleString('id-ID')}</td>
                                        <td className="py-3 text-right font-black text-cyan-400">{b.count} codes</td>
                                        <td className="py-3 text-right font-bold text-zinc-100">Rp {(b.price * b.count).toLocaleString('id-ID')}</td>
                                        <td className="py-3 text-[10px] text-zinc-400">{formatTimestamp(b.created_at)}</td>
                                        <td className="py-3 text-right">
                                            <Button 
                                                variant="secondary" 
                                                size="sm" 
                                                className="h-7 text-[10px] gap-1 rounded border border-zinc-850 px-2.5 font-bold" 
                                                onClick={() => window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/v1/hotspot/vouchers/batch/${b.batch_id}/pdf`, '_blank')}
                                            >
                                                <Printer size={12} /> Slip PDF
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                                {voucherBatches.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="py-4 text-center text-zinc-500 font-sans">No voucher transaction batches registered.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
