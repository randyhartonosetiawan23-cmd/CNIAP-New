// [2026-05-04] Antigravity
// CHANGE  : Rebuilt NasStats to be fully data-driven with semantic accuracy
// REASON  : Prior version used fake constant sparklines (0.9, 0.6) and a low-value 'vendor count' card
// IMPACT  : NAS Inventory stats row — all 5 metric cards
// REF     : UI-UX-PROFESSIONALIZATION, RULE-6-ANTI-HALLUCINATION

"use client";

import React from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { 
    IconServer as Server, 
    IconActivity as Activity, 
    IconAlertTriangle as Alert, 
    IconRadar as Radar,
    IconShieldCheck as ShieldCheck
} from '@tabler/icons-react';
import { motion } from 'framer-motion';

interface NasStatsProps {
    stats: {
        total: number;
        monitored: number;
        online: number;
        offline: number;
        degraded: number;
        mikrotik: number;
        coverage: number;
        reliability: number;
        security: number;
        unmanaged: number;
        vendors: number;
    };
}

export function NasStats({ stats }: NasStatsProps) {
    // [2026-05-04] Antigravity: Derive fault color from actual operational state
    const faultCount = stats.offline + stats.degraded;
    const faultColor = stats.offline > 0 ? "danger" : stats.degraded > 0 ? "warning" : "success";

    return (
        <div className="flex flex-wrap items-stretch justify-start gap-4">
            {/* Card 1: Fleet Status — online vs total, most critical NOC metric */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Fleet Status"
                    value={`${stats.online}\u00a0/\u00a0${stats.total}`}
                    subValue="Nodes Online"
                    color={stats.online === stats.total && stats.total > 0 ? "success" : stats.online > 0 ? "warning" : "neutral"}
                    icon={<Server className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            {/* Card 2: Reliability — percentage of monitored nodes that are online */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Service Reliability"
                    value={`${stats.reliability}%`}
                    subValue={`${stats.monitored} Monitored`}
                    color={stats.reliability >= 99 ? "success" : stats.reliability >= 80 ? "warning" : "danger"}
                    icon={<Activity className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            {/* Card 3: Fault Summary — offline + degraded nodes with granular context */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Active Faults"
                    value={faultCount}
                    subValue={faultCount === 0 ? "All Clear" : `${stats.offline} Down · ${stats.degraded} Degraded`}
                    color={faultColor}
                    icon={<Alert className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            {/* Card 4: Monitoring Coverage — % of assets under active ICMP/SNMP monitoring */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Monitoring Coverage"
                    value={`${stats.coverage}%`}
                    subValue={stats.unmanaged > 0 ? `${stats.unmanaged} Unmanaged` : "Full Coverage"}
                    color={stats.coverage === 100 ? "success" : stats.coverage >= 80 ? "warning" : "danger"}
                    icon={<Radar className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            {/* Card 5: Secret Compliance — percentage of NAS with RADIUS secret configured */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Secret Compliance"
                    value={`${stats.security}%`}
                    subValue={stats.security === 100 ? "All Secrets Set" : `${Math.round(((100 - stats.security) / 100) * stats.total)} Missing`}
                    color={stats.security === 100 ? "success" : stats.security >= 80 ? "warning" : "danger"}
                    icon={<ShieldCheck className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>
        </div>
    );
}
