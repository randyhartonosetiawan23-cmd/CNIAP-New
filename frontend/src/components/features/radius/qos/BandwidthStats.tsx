// [2026-05-04] Antigravity
// CHANGE  : Refined BandwidthStats icons and labels to achieve absolute parity with NasStats aesthetics
// REASON  : Ensuring high-fidelity consistency across the NOC management plane
// IMPACT  : Bandwidth Profiles telemetry summary
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React, { useMemo } from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { 
    IconBolt as Bolt,
    IconShieldCheck as ShieldCheck,
    IconAlertTriangle as Alert,
    IconChartLine as ChartLine,
    IconLayersIntersect as Layers
} from '@tabler/icons-react';
import { motion } from 'framer-motion';
import type { BandwidthProfile } from '@/types';

interface BandwidthStatsProps {
    profiles: BandwidthProfile[];
}

export const BandwidthStats: React.FC<BandwidthStatsProps> = ({ profiles }) => {
    const stats = useMemo(() => {
        const total = profiles.length;
        const withBurst = profiles.filter(p => p.download_burst_limit || p.upload_burst_limit).length;
        const highPriority = profiles.filter(p => p.priority <= 2).length;
        const compliant = profiles.filter(p => p.download_limit > 0 && p.upload_limit > 0).length;
        
        const avgDownload = total > 0 
            ? (profiles.reduce((acc, p) => acc + p.download_limit, 0) / total) / 1000000 
            : 0;

        return {
            total,
            burstPercentage: total > 0 ? Math.round((withBurst / total) * 100) : 0,
            highPriority,
            complianceScore: total > 0 ? Math.round((compliant / total) * 100) : 100,
            avgDownload
        };
    }, [profiles]);

    return (
        <div className="flex flex-wrap items-stretch justify-start gap-4">
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Template Capacity"
                    value={stats.total}
                    subValue="QoS Definitions"
                    color="neutral"
                    icon={<Layers className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Average Throughput"
                    value={`${stats.avgDownload.toFixed(1)}M`}
                    subValue="Downlink Baseline"
                    color="info"
                    icon={<ChartLine className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Burst Activation"
                    value={`${stats.burstPercentage}%`}
                    subValue="Templates w/ Burst"
                    icon={<Bolt className="w-5 h-5" />}
                    color="success"
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Priority Density"
                    value={stats.highPriority.toString()}
                    subValue="RT/High Templates"
                    icon={<Alert className="w-5 h-5" />}
                    color={stats.highPriority > 0 ? "warning" : "neutral"}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>

            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Registry Integrity"
                    value={`${stats.complianceScore}%`}
                    subValue="Policy Compliant"
                    icon={<ShieldCheck className="w-5 h-5" />}
                    color={stats.complianceScore === 100 ? "success" : stats.complianceScore > 80 ? "warning" : "danger"}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                />
            </motion.div>
        </div>
    );
};
