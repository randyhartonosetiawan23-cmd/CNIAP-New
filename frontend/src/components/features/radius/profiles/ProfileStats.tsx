// [2026-05-04] Antigravity
// CHANGE  : Created ProfileStats component with industrial "Pure Enterprise Zinc" aesthetic
// REASON  : Consistency with NAS Inventory dashboard
// IMPACT  : RADIUS Profiles page UI
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { 
    IconLayersIntersect as Layers, 
    IconActivity as Activity, 
    IconBolt as Zap,
    IconShieldCheck as ShieldCheck
} from '@tabler/icons-react';
import { motion } from 'framer-motion';
import type { ProfileStats as ProfileStatsType } from './profile-management.types';

interface ProfileStatsProps {
    stats: ProfileStatsType;
    loading?: boolean;
}

export function ProfileStats({ stats, loading = false }: ProfileStatsProps) {
    return (
        <div className="flex flex-wrap items-stretch justify-start gap-4">
            {/* Card 1: Directory Volume */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Profile Directory"
                    value={stats.total}
                    subValue="Defined RADIUS Groups"
                    color="neutral"
                    icon={<Layers className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>

            {/* Card 2: Strategic Active Count */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Active Policies"
                    value={stats.active}
                    subValue="In-Service Groups"
                    color="success"
                    icon={<Activity className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>

            {/* Card 3: QoS Integration Plane */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="QoS Integration"
                    value={`${stats.qosCoverage}%`}
                    subValue="Bandwidth Linked"
                    color="warning"
                    icon={<Zap className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>

            {/* Card 4: Concurrency Hardening */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Concurrency Limit"
                    value={stats.concurrencyTotal}
                    subValue="Total Allowed Flows"
                    color="info"
                    icon={<Layers className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>

            {/* Card 5: Security Plane */}
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
                className="flex-1 min-w-[200px] max-w-[280px]"
            >
                <MetricCard
                    title="Security Vault"
                    value={stats.total}
                    subValue="Protected Profiles"
                    color="neutral"
                    icon={<ShieldCheck className="w-5 h-5" />}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>
        </div>
    );
}
