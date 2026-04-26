'use client';

import React, { useState } from 'react';
import { 
    ShieldAlert, 
    ShieldCheck, 
    Search, 
    Lock, 
    Unlock, 
    Activity,
    Shield,
    Zap,
    AlertTriangle,
    Eye,
    Crosshair
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { securityApi, type XDPActionResponse, type SpoofingAlert } from '@/services/securityApi';
import { BentoCard } from '@/components/ui/BentoCard';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from "@/components/ui/Button";
import { Input } from '@/components/ui/Input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { useToast } from '@/context/ToastContext';
import { RealtimeStatusDot } from '@/components/ui/RealtimeStatusDot';

// == Components ==

function XDPBlockControl() {
    const [ip, setIp] = useState('');
    const [reason, setReason] = useState('policy_violation');
    const [isLoading, setIsLoading] = useState(false);
    const [lastAction, setLastAction] = useState<XDPActionResponse | null>(null);
    const { showSuccess, showError } = useToast();

    const handleBlock = async () => {
        if (!ip) return;
        setIsLoading(true);
        try {
            const res = await securityApi.blockIp(ip, reason);
            setLastAction(res);
            if (res.success) showSuccess("IP Blocked", `XDP Kernel suppression active for ${ip}`);
            else showError("Block Failed", res.message);
        } catch {
            showError("Command Error", 'Failed to communicate with XDP security driver');
        } finally {
            setIsLoading(false);
        }
    };

    const handleUnblock = async () => {
        if (!ip) return;
        setIsLoading(true);
        try {
            const res = await securityApi.unblockIp(ip);
            setLastAction(res);
            if (res.success) showSuccess("IP Unblocked", `Restored network access for ${ip}`);
            else showError("Unblock Failed", res.message);
        } catch {
            showError("Command Error", 'Failed to communicate with XDP security driver');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row gap-4">
                <div className="relative flex-1 group">
                    <Input
                        placeholder="IPv4 Address (e.g. 192.168.1.50)"
                        value={ip}
                        onChange={e => setIp(e.target.value)}
                        className="pl-10 bg-[rgba(0,0,0,0.2)] border-border/50 focus:border-[rgba(6,182,212,0.5)] transition-all"
                    />
                    <Crosshair className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted group-focus-within:text-primary transition-colors" />
                </div>
                <Select value={reason} onValueChange={setReason}>
                    <SelectTrigger className="w-full md:w-[200px] bg-[rgba(0,0,0,0.2)] border-border/50">
                        <SelectValue placeholder="Reason" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="policy_violation">Policy Violation</SelectItem>
                        <SelectItem value="ddos_attempt">DDoS Attempt</SelectItem>
                        <SelectItem value="brute_force">Brute Force</SelectItem>
                        <SelectItem value="manual">Manual Block</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <div className="flex gap-4">
                <Button
                    variant="destructive"
                    onClick={handleBlock}
                    isLoading={isLoading}
                    disabled={!ip}
                    className="flex-1 shadow-lg shadow-destructive/10"
                    leftIcon={<Lock className="w-4 h-4" />}
                >
                    Block IP (XDP)
                </Button>
                <Button
                    variant="outline"
                    className="flex-1 border-[rgba(16,185,129,0.3)] text-emerald-500 hover:bg-[rgba(16,185,129,0.1)]"
                    onClick={handleUnblock}
                    isLoading={isLoading}
                    disabled={!ip}
                    leftIcon={<Unlock className="w-4 h-4" />}
                >
                    Unblock IP
                </Button>
            </div>

            <AnimatePresence>
                {lastAction && (
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }} 
                        animate={{ opacity: 1, scale: 1 }} 
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="p-4 bg-surface-2 rounded-xl border border-border/50 text-[11px] font-mono relative overflow-hidden"
                    >
                        <div className="absolute top-0 right-0 p-2 opacity-[0.1]">
                            <Shield className="w-8 h-8" />
                        </div>
                        <div className={lastAction.success ? "text-emerald-400 font-bold" : "text-destructive font-bold"}>
                            STATUS: {lastAction.message.toUpperCase()}
                        </div>
                        <div className="text-foreground-muted mt-1 uppercase tracking-tighter">DRIVER ACTION: {lastAction.action}</div>
                        <div className="text-foreground-muted uppercase tracking-tighter">TIMESTAMP: {new Date(lastAction.timestamp).toLocaleTimeString()}</div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function SpoofingScanner() {
    const [alerts, setAlerts] = useState<SpoofingAlert[]>([]);
    const [isScanning, setIsScanning] = useState(false);
    const { showSuccess, showError } = useToast();

    const runScan = async () => {
        setIsScanning(true);
        try {
            const res = await securityApi.checkSpoofing(60); // Last hour
            setAlerts(res);
            if (res.length === 0) showSuccess("Network Clean", 'No spoofing patterns detected in core fabric.');
            else showError("Threats Detected", `${res.length} potential spoofing threats require investigation.`);
        } catch {
            showError("Scan Error", 'Failed to initiate network-wide spoofing scan.');
        } finally {
            setIsScanning(false);
        }
    };

    return (
        <div className="space-y-6">
            <Button
                variant="outline"
                onClick={runScan}
                isLoading={isScanning}
                className="w-full h-auto py-6 text-base font-bold border-[rgba(6,182,212,0.3)] text-primary hover:bg-[rgba(6,182,212,0.05)] group"
                leftIcon={<Search className={`w-5 h-5 ${isScanning ? 'animate-spin' : 'group-hover:scale-110 transition-transform'}`} />}
            >
                {isScanning ? 'ORCHESTRATING SCAN...' : 'INITIATE SPOOFING SCAN (60M WINDOW)'}
            </Button>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                <AnimatePresence mode="popLayout">
                    {alerts.map((alert, idx) => (
                        <motion.div
                            key={`${alert.mac_address}-${idx}`}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className="bg-[rgba(0,0,0,0.2)] border border-destructive/20 rounded-xl p-4 flex gap-4 items-start group hover:border-destructive/50 transition-colors"
                        >
                            <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center text-destructive group-hover:scale-110 transition-transform">
                                <ShieldAlert className="w-5 h-5" />
                            </div>
                            <div className="flex-1 space-y-1">
                                <div className="flex items-center justify-between">
                                    <div className="text-destructive font-black text-xs uppercase tracking-widest">
                                        {alert.spoof_type.replace('_', ' ')}
                                    </div>
                                    <Badge variant="destructive" className="text-[9px] px-1.5 py-0">{(alert.confidence_score * 100).toFixed(0)}% CONFIDENCE</Badge>
                                </div>
                                <div className="text-sm text-foreground font-bold">
                                    Trusted MAC <span className="text-primary font-mono">{alert.mac_address}</span> conflict.
                                </div>
                                <p className="text-[10px] text-foreground-muted leading-relaxed">
                                    {alert.details} • Detected on {alert.nas_ip_address}
                                </p>
                            </div>
                        </motion.div>
                    ))}
                    {!isScanning && alerts.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-12 text-foreground-muted">
                            <ShieldCheck className="w-12 h-12 mb-3 opacity-[0.2]" />
                            <p className="text-xs font-bold uppercase tracking-widest">Zero Threats Detected</p>
                        </div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}

// == Page ==

export default function SecurityOpsPage() {
    return (
        <PageContainer>
            <PageHeader
                title="Security Operations"
                subtitle="Deep packet inspection and XDP Kernel-level threat suppression engine."
                icon={Shield}
                breadcrumbs={[{ label: 'Security' }, { label: 'Operations' }]}
                actions={
                    <div className="flex items-center gap-3 px-4 py-2 bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded-xl">
                        <RealtimeStatusDot status="online" size="sm" pulse />
                        <span className="text-xs font-black text-emerald-500 uppercase tracking-widest">
                            XDP Engine Active
                        </span>
                    </div>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <BentoCard
                    title="Kernel IP Suppression"
                    subtitle="Direct eBPF/XDP blocking for low-latency mitigation"
                    icon={ShieldAlert}
                    className="p-6 h-auto bg-surface-1 border-border/50"
                >
                    <div className="mt-6">
                        <XDPBlockControl />
                    </div>
                </BentoCard>

                <BentoCard
                    title="Intelligence Scanner"
                    subtitle="Heuristic analysis for MAC spoofing and travel anomalies"
                    icon={Eye}
                    className="p-6 h-auto bg-surface-1 border-border/50"
                >
                    <div className="mt-6">
                        <SpoofingScanner />
                    </div>
                </BentoCard>
            </div>
            
            {/* Global Security Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
                <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                    <p className="text-[10px] font-black text-foreground-muted uppercase tracking-widest">Active Filters</p>
                    <div className="flex items-center justify-between">
                        <span className="text-2xl font-black text-white">124</span>
                        <Zap className="w-5 h-5 text-yellow-400" />
                    </div>
                </div>
                <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                    <p className="text-[10px] font-black text-foreground-muted uppercase tracking-widest">DDoS Quashed</p>
                    <div className="flex items-center justify-between">
                        <span className="text-2xl font-black text-white">8.4k</span>
                        <Activity className="w-5 h-5 text-primary" />
                    </div>
                </div>
                <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                    <p className="text-[10px] font-black text-foreground-muted uppercase tracking-widest">Threat Level</p>
                    <div className="flex items-center justify-between">
                        <span className="text-2xl font-black text-emerald-500">LOW</span>
                        <ShieldCheck className="w-5 h-5 text-emerald-500" />
                    </div>
                </div>
                <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                    <p className="text-[10px] font-black text-foreground-muted uppercase tracking-widest">Audit Score</p>
                    <div className="flex items-center justify-between">
                        <span className="text-2xl font-black text-white">98/100</span>
                        <AlertTriangle className="w-5 h-5 text-primary" />
                    </div>
                </div>
            </div>
        </PageContainer>
    );
}
