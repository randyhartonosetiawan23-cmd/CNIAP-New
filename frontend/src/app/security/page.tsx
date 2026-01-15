'use client';

import React, { useState } from 'react';
import { ShieldAlert, ShieldCheck, Search, Lock, Unlock, Network } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { securityApi, type XDPActionResponse, type SpoofingAlert } from '@/services/securityApi';
import BentoCard from '@/components/ui/BentoCard';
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
        } catch (_err) {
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
        } catch (_err) {
            toast.error('Failed to unblock IP');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex gap-4">
                <input
                    type="text"
                    placeholder="IPv4 Address (e.g. 192.168.1.50)"
                    className="flex-1 bg-black/40 border border-slate-800 rounded-lg px-4 py-2 text-white outline-none focus:border-red-500/50"
                    value={ip}
                    onChange={e => setIp(e.target.value)}
                />
                <select
                    className="bg-black/40 border border-slate-800 rounded-lg px-4 py-2 text-white outline-none"
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                >
                    <option value="policy_violation">Policy Violation</option>
                    <option value="ddos_attempt">DDoS Attempt</option>
                    <option value="brute_force">Brute Force</option>
                    <option value="manual">Manual Block</option>
                </select>
            </div>

            <div className="flex gap-4">
                <button
                    onClick={handleBlock}
                    disabled={isLoading || !ip}
                    className="flex-1 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-500 py-2 rounded-lg flex items-center justify-center gap-2 transition-all"
                >
                    <Lock size={18} /> Block IP (XDP)
                </button>
                <button
                    onClick={handleUnblock}
                    disabled={isLoading || !ip}
                    className="flex-1 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-500 py-2 rounded-lg flex items-center justify-center gap-2 transition-all"
                >
                    <Unlock size={18} /> Unblock IP
                </button>
            </div>

            {lastAction && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="p-4 bg-slate-900/50 rounded-lg border border-slate-800 text-sm font-mono">
                    <div className={lastAction.success ? "text-emerald-400" : "text-red-400"}>
                        Status: {lastAction.message}
                    </div>
                    <div className="text-slate-400 mt-1">Action: {lastAction.action}</div>
                    <div className="text-slate-400">Timestamp: {lastAction.timestamp}</div>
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
        } catch (_err) {
            toast.error('Scan failed');
        } finally {
            setIsScanning(false);
        }
    };

    return (
        <div className="space-y-6">
            <button
                onClick={runScan}
                disabled={isScanning}
                className="w-full bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-500 py-4 rounded-xl flex items-center justify-center gap-3 transition-all text-lg font-medium"
            >
                {isScanning ? <Network className="animate-spin" /> : <Search />}
                {isScanning ? 'Scanning Network...' : 'Run Spoofing Scan (Last 60m)'}
            </button>

            <div className="space-y-3">
                <AnimatePresence>
                    {alerts.map((alert, idx) => (
                        <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-red-500/5 border border-red-500/20 rounded-lg p-4 flex gap-4 items-start"
                        >
                            <ShieldAlert className="text-red-500 shrink-0 mt-1" />
                            <div className="space-y-1">
                                <div className="text-red-400 font-medium">Potential Spoofing: {alert.spoof_type.replace('_', ' ')}</div>
                                <div className="text-sm text-slate-400">
                                    Trusted MAC <span className="text-white font-mono">{alert.mac_address}</span> seen on multiple IPs/Sessions.
                                </div>
                                <div className="text-xs text-slate-500 font-mono mt-1">
                                    {alert.details} | Confidence: {(alert.confidence_score * 100).toFixed(0)}%
                                </div>
                            </div>
                        </motion.div>
                    ))}
                    {!isScanning && alerts.length === 0 && (
                        <div className="text-center text-slate-500 py-8">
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
        <div className="min-h-screen bg-[#050912] text-slate-200 p-8 pt-24 font-sans">
            <div className="max-w-7xl mx-auto space-y-8">

                <div className='flex items-center justify-between'>
                    <div>
                        <h1 className="text-3xl font-bold bg-gradient-to-r from-red-400 to-amber-400 bg-clip-text text-transparent">
                            Security Operations
                        </h1>
                        <p className="text-slate-400 mt-2">XDP Kernel Blocking & Threat Intelligence</p>
                    </div>
                    <div className="px-4 py-2 bg-slate-900 rounded-lg border border-slate-800 flex items-center gap-2 text-sm text-emerald-400">
                        <ShieldCheck size={16} /> Security Engine Active
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <BentoCard
                        title="XDP IP Suppression"
                        icon={<ShieldAlert className="text-red-400" />}
                        className="p-6"
                    >
                        <div className="mt-6">
                            <XDPBlockControl />
                        </div>
                    </BentoCard>

                    <BentoCard
                        title="Spoofing Detection Scanner"
                        icon={<Search className="text-sky-400" />}
                        className="p-6"
                    >
                        <div className="mt-6">
                            <SpoofingScanner />
                        </div>
                    </BentoCard>
                </div>

            </div>
        </div>
    );
}
