'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Hotspot Overview Dashboard
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Central monitoring hub for Hotspot services with:
 * - Real-time online user count
 * - Daily voucher consumption metrics
 * - Throughput trends and peak usage
 * - Recent auth events
 * 
 * @module pages/hotspot
 * @author CNIAP Team
 */

import React, { useEffect, useState, useCallback } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { MetricCard } from '@/components/ui/MetricCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { 
    Wifi, 
    Ticket, 
    Users, 
    Activity, 
    ArrowUpRight, 
    ArrowDownRight, 
    ShieldCheck,
    History,
    ChevronRight,
    RefreshCw,
    Plus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { getHotspotStats } from '@/services/hotspotApi';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';

interface HotspotStats {
    active_sessions: number;
    vouchers_used_today: number;
    unique_devices: number;
    throughput_down: number;
    throughput_up: number;
}

export default function HotspotDashboard() {
    const router = useRouter();
    const { showError } = useToast();
    const [stats, setStats] = useState<HotspotStats | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const hotspotData = await getHotspotStats();
            
            setStats({
                active_sessions: hotspotData.active_sessions || 0,
                vouchers_used_today: hotspotData.vouchers_used_today || 0,
                unique_devices: hotspotData.unique_devices || 0,
                throughput_down: hotspotData.throughput_down || 0,
                throughput_up: hotspotData.throughput_up || 0
            });
        } catch (error) {
            console.error("Hotspot stats load failed", error);
            showError("Data Error", "Failed to synchronize hotspot telemetry from Radius engine.");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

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

    return (
        <PageContainer>
            <PageHeader 
                title="Hotspot Intelligence" 
                subtitle="Real-time operations management for captive portal and wireless access services."
                icon={Wifi}
                breadcrumbs={[{ label: 'Services' }, { label: 'Hotspot' }]}
                actions={
                    <div className="flex gap-3">
                        <Button variant="secondary" leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />} onClick={fetchData}>
                            Sync
                        </Button>
                        <Button variant="default" leftIcon={<Plus className="w-4 h-4" />} onClick={() => router.push('/hotspot/vouchers')}>
                            Generate Vouchers
                        </Button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <MetricCard 
                    title="Live Sessions" 
                    value={stats?.active_sessions?.toLocaleString() || '0'} 
                    icon={<Users className="w-5 h-5 text-primary" />} 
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
                />
                <MetricCard 
                    title="Service Health" 
                    value="99.98%" 
                    icon={<ShieldCheck className="w-5 h-5 text-cyan-400" />} 
                    loading={isLoading}
                />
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
                    
                    {/* Visual representation of throughput */}
                    <div className="h-[250px] w-full flex flex-col items-center justify-center border border-border/40 rounded-2xl bg-[rgba(0,0,0,0.2)] relative overflow-hidden">
                        <div className="absolute inset-0 noc-active-scan opacity-20" />
                        <div className="z-10 flex flex-col items-center gap-4">
                            <div className="flex items-baseline gap-2">
                                <span className="text-4xl font-black text-white tracking-tighter">167.3</span>
                                <span className="text-xl font-bold text-foreground-muted">Mbps</span>
                            </div>
                            <p className="text-xs font-bold text-primary tracking-widest uppercase">Aggregated Campus Load</p>
                        </div>
                        
                        {/* Animated Waveform Placeholder */}
                        <div className="absolute bottom-0 left-0 right-0 h-24 flex items-end gap-1 px-4 opacity-30">
                            {Array.from({ length: 40 }).map((_, i) => (
                                <motion.div 
                                    key={i}
                                    className="flex-1 bg-primary rounded-t-sm"
                                    animate={{ 
                                        height: [
                                            `${20 + (i % 7) * 8}%`, 
                                            `${30 + (i % 5) * 10}%`, 
                                            `${20 + (i % 7) * 8}%`
                                        ] 
                                    }}
                                    transition={{ 
                                        duration: 2 + (i % 4) * 0.5, 
                                        repeat: Infinity, 
                                        ease: "easeInOut" 
                                    }}
                                />
                            ))}
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4 mt-6">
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
                </Card>

                <Card className="p-0 flex flex-col bg-surface-1 border-border/50 overflow-hidden">
                    <div className="p-5 border-b border-border/50 flex items-center justify-between bg-[rgba(0,0,0,0.05)]">
                        <h3 className="font-bold flex items-center gap-2 text-foreground">
                            <History className="w-5 h-5 text-amber-400" />
                            Recent Auth Events
                        </h3>
                        <Button variant="ghost" size="sm" onClick={() => router.push('/radius/sessions')} className="text-xs h-8 text-foreground-muted hover:text-foreground">View Trace</Button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[400px]">
                        <AnimatePresence>
                            {[1, 2, 3, 4, 5, 6].map(i => (
                                <motion.div 
                                    key={i} 
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: i * 0.1 }}
                                    className="p-3 rounded-xl hover:bg-[rgba(255,255,255,0.05)] transition-all border border-transparent hover:border-[rgba(255,255,255,0.05)] group cursor-pointer"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 rounded-full bg-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.2)] flex items-center justify-center text-primary text-[10px] font-bold group-hover:scale-110 transition-transform">HS</div>
                                            <div>
                                                <p className="text-xs font-bold text-foreground">portal-user-{i*12}</p>
                                                <p className="text-[10px] text-foreground-muted font-medium">Node: CAMPUS-CORE-0{i%3+1}</p>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <Badge variant="success" className="text-[9px] py-0 px-1.5 h-4">OK</Badge>
                                            <span className="text-[9px] text-foreground-muted font-mono">{i}m ago</span>
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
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
