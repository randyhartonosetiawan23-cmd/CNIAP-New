'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Identity Forensic View
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Deep-dive analysis for OAuth identities and associated devices.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useParams, useRouter } from '@/lib/next-compat';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MetricCard } from '@/components/ui/MetricCard';
import { Badge } from '@/components/ui/Badge';
import { 
    getHotspotIdentity, 
    getHotspotDevices, 
    type HotspotIdentity, 
    type HotspotDevice 
} from '@/services/hotspot-api';
import { formatBytes, formatTimestamp } from '@/lib/formatters';
import { useToast } from '@/context/ToastContext';
import { 
    User, 
    Laptop, 
    Smartphone, 
    Activity, 
    History, 
    ArrowLeft,
    Mail,
    Globe,
    Zap
} from 'lucide-react';
import { motion } from 'framer-motion';

export default function IdentityDetailPage() {
    const { id } = useParams();
    const router = useRouter();
    const { showError } = useToast();
    const [identity, setIdentity] = useState<HotspotIdentity | null>(null);
    const [devices, setDevices] = useState<HotspotDevice[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchData = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        try {
            const [identityData, deviceData] = await Promise.all([
                getHotspotIdentity(id as string),
                getHotspotDevices({ identity_id: Number(id) })
            ]);
            setIdentity(identityData);
            setDevices(deviceData.items);
        } catch {
            showError("Forensic Error", "Could not retrieve identity profile.");
        } finally {
            setLoading(false);
        }
    }, [id, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    if (loading || !identity) {
        return <PageContainer><div className="animate-pulse space-y-8"><div className="h-20 bg-white/5 rounded-2xl" /></div></PageContainer>;
    }

    return (
        <PageContainer>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
                <PageHeader
                    title={`Identity: ${identity.username}`}
                    subtitle="OAuth profile data, multi-device tracking, and historical usage forensics."
                    icon={User}
                    actions={
                        <Button variant="outline" size="sm" onClick={() => router.back()}>
                            <ArrowLeft className="w-4 h-4 mr-2" /> Back
                        </Button>
                    }
                />

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
                    <MetricCard title="Total Consumption" value={formatBytes(identity.total_bytes)} icon={<Zap className="w-5 h-5 text-primary" />} />
                    <MetricCard title="Active Devices" value={devices.length.toString()} icon={<Smartphone className="w-5 h-5 text-emerald-400" />} />
                    <MetricCard title="Total Sessions" value={identity.total_sessions.toString()} icon={<Activity className="w-5 h-5 text-amber-400" />} />
                    <MetricCard title="Provider" value={identity.provider.toUpperCase()} icon={<Globe className="w-5 h-5 text-indigo-400" />} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <Card className="lg:col-span-1 p-6 bg-surface-1 border-white/5">
                        <div className="flex flex-col items-center text-center">
                            <div className="w-24 h-24 rounded-full bg-primary/10 border-2 border-primary/20 flex items-center justify-center mb-4">
                                {identity.avatar_url ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img src={identity.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
                                ) : (
                                    <User className="w-12 h-12 text-primary" />
                                )}
                            </div>
                            <h3 className="text-xl font-black text-foreground">{identity.full_name || identity.username}</h3>
                            <div className="flex items-center gap-2 mt-2 text-muted-foreground">
                                <Mail className="w-4 h-4" />
                                <span className="text-sm">{identity.email || 'No email provided'}</span>
                            </div>
                            <div className="mt-6 w-full space-y-3">
                                <div className="flex justify-between items-center p-3 rounded-xl bg-white/5 border border-white/5">
                                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Trust Status</span>
                                    <Badge variant="success" className="text-[10px]">VERIFIED</Badge>
                                </div>
                                <div className="flex justify-between items-center p-3 rounded-xl bg-white/5 border border-white/5">
                                    <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Last Login</span>
                                    <span className="text-xs font-mono">{identity.last_login ? formatTimestamp(identity.last_login) : 'Never'}</span>
                                </div>
                            </div>
                        </div>
                    </Card>

                    <div className="lg:col-span-2 space-y-6">
                        <Card className="p-6 bg-surface-1 border-white/5">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="font-bold flex items-center gap-2 text-foreground">
                                    <Laptop className="w-5 h-5 text-primary" />
                                    Associated Devices
                                </h3>
                                <Badge variant="outline">{devices.length}</Badge>
                            </div>
                            <div className="space-y-3">
                                {devices.map((device) => (
                                    <div key={device.id} className="p-4 rounded-xl bg-white/5 border border-transparent hover:border-white/10 transition-all flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="p-2 rounded-lg bg-primary/10 text-primary">
                                                {device.hostname?.toLowerCase().includes('iphone') ? <Smartphone size={18} /> : <Laptop size={18} />}
                                            </div>
                                            <div>
                                                <p className="text-sm font-mono font-bold text-foreground">{device.mac_address}</p>
                                                <p className="text-[10px] text-muted-foreground uppercase tracking-widest">{device.vendor || 'Unknown Hardware'}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Last Seen</p>
                                            <p className="text-xs font-mono">{formatTimestamp(device.last_seen)}</p>
                                        </div>
                                    </div>
                                ))}
                                {devices.length === 0 && (
                                    <div className="py-12 text-center text-muted-foreground">
                                        <History className="w-12 h-12 mx-auto mb-4 opacity-10" />
                                        <p className="text-sm font-bold uppercase tracking-widest">No devices linked</p>
                                    </div>
                                )}
                            </div>
                        </Card>
                    </div>
                </div>
            </motion.div>
        </PageContainer>
    );
}
