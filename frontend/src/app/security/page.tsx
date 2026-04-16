'use client';

import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck, Search, Lock, Unlock, Network } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { securityApi, type XDPActionResponse, type SpoofingAlert } from '@/services/securityApi';
import { BentoCard } from '@/components/ui/BentoCard';
import { PageContainer, PageHeader } from '@/components/ui/PageContainer';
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
import { toast } from 'react-hot-toast';

// == Components ==

function XDPBlockControl() {
    const [ip, setIp] = useState('');
    const [reason, setReason] = useState('policy_violation');
    const [isLoading, setIsLoading] = useState(false);
    const [lastAction, setLastAction] = useState<XDPActionResponse | null>(null);

    const handleBlock = async () => {
        if (!ip) return;
        setIsLoading(true);
        try {
            const res = await securityApi.blockIp(ip, reason);
            setLastAction(res);
            if (res.success) toast.success(`Blocked IP: ${ip}`);
            else toast.error(res.message);
        } catch {
            toast.error('Failed to block IP');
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
            if (res.success) toast.success(`Unblocked IP: ${ip}`);
            else toast.error(res.message);
        } catch {
            toast.error('Failed to unblock IP');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row gap-4">
                <Input
                    placeholder="IPv4 Address (e.g. 192.168.1.50)"
                    value={ip}
                    onChange={e => setIp(e.target.value)}
                    className="flex-1"
                />
                <Select value={reason} onValueChange={setReason}>
                    <SelectTrigger className="w-full md:w-[200px]">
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
                    disabled={isLoading || !ip}
                    className="flex-1"
                >
                    <Lock className="w-4 h-4 mr-2" /> Block IP (XDP)
                </Button>
                <Button
                    variant="default" // Using default as Emerald/Success replacement or custom variant if detailed
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" // Override for success color if success variant doesn't exist yet
                    onClick={handleUnblock}
                    disabled={isLoading || !ip}
                >
                    <Unlock className="w-4 h-4 mr-2" /> Unblock IP
                </Button>
            </div>

            {lastAction && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 bg-muted/50 rounded-lg border border-border text-sm font-mono">
                    <div className={lastAction.success ? "text-success" : "text-destructive"}>
                        Status: {lastAction.message}
                    </div>
                    <div className="text-muted-foreground mt-1">Action: {lastAction.action}</div>
                    <div className="text-muted-foreground">Timestamp: {lastAction.timestamp}</div>
                </motion.div>
            )}
        </div>
    );
}

function SpoofingScanner() {
    const [alerts, setAlerts] = useState<SpoofingAlert[]>([]);
    const [isScanning, setIsScanning] = useState(false);

    const runScan = async () => {
        setIsScanning(true);
        try {
            const res = await securityApi.checkSpoofing(60); // Last hour
            setAlerts(res);
            if (res.length === 0) toast.success('No spoofing detected');
            else toast.error(`${res.length} potential spoofing threats detected!`);
        } catch {
            toast.error('Scan failed');
        } finally {
            setIsScanning(false);
        }
    };

    return (
        <div className="space-y-6">
            <Button
                variant="outline"
                onClick={runScan}
                disabled={isScanning}
                className="w-full h-auto py-4 text-lg font-medium border-sky-500/30 text-sky-500 hover:text-sky-400 hover:bg-sky-500/10"
            >
                {isScanning ? <Network className="w-5 h-5 mr-3 animate-spin" /> : <Search className="w-5 h-5 mr-3" />}
                {isScanning ? 'Scanning Network...' : 'Run Spoofing Scan (Last 60m)'}
            </Button>

            <div className="space-y-3">
                <AnimatePresence>
                    {alerts.map((alert, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-destructive/5 border border-destructive/20 rounded-lg p-4 flex gap-4 items-start"
                        >
                            <ShieldAlert className="text-destructive shrink-0 mt-1" />
                            <div className="space-y-1">
                                <div className="text-destructive font-medium">Potential Spoofing: {alert.spoof_type.replace('_', ' ')}</div>
                                <div className="text-sm text-muted-foreground">
                                    Trusted MAC <span className="text-foreground font-mono">{alert.mac_address}</span> seen on multiple IPs/Sessions.
                                </div>
                                <div className="text-xs text-muted-foreground font-mono mt-1">
                                    {alert.details} | Confidence: {(alert.confidence_score * 100).toFixed(0)}%
                                </div>
                            </div>
                        </motion.div>
                    ))}
                    {!isScanning && alerts.length === 0 && (
                        <div className="text-center text-muted-foreground py-8">
                            No threats detected in the scan window.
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
                description="XDP Kernel Blocking & Theat Intelligence"
                actions={
                    <Badge variant="outline" className="bg-success/10 text-success border-success/20 px-3 py-1 text-sm font-medium">
                        <ShieldCheck className="w-4 h-4 mr-2" />
                        Security Engine Active
                    </Badge>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <BentoCard
                    title="XDP IP Suppression"
                    icon={ShieldAlert}
                    className="p-6 h-auto"
                >
                    <div className="mt-6">
                        <XDPBlockControl />
                    </div>
                </BentoCard>

                <BentoCard
                    title="Spoofing Detection Scanner"
                    icon={Search}
                    className="p-6 h-auto"
                >
                    <div className="mt-6">
                        <SpoofingScanner />
                    </div>
                </BentoCard>
            </div>
        </PageContainer>
    );
}
