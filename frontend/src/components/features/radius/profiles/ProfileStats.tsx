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
    IconShieldCheck as ShieldCheck,
    IconUsers as Users
} from '@tabler/icons-react';
import { motion } from 'framer-motion';
import type { ProfileStats as ProfileStatsType } from './profile-management.types';

interface ProfileStatsProps {
    stats: ProfileStatsType;
    loading?: boolean;
}

export function ProfileStats({ stats, loading = false }: ProfileStatsProps) {
    const getTimelineProfile = (type: 'capacity' | 'reliability' | 'security') => {
        const segments = 48;
        const profile = new Array(segments).fill(0);
        
        for (let i = 0; i < segments; i++) {
            const ratio = (i / segments);
            if (type === 'capacity') profile[i] = 0.8;
            if (type === 'reliability') profile[i] = ratio <= (stats.active / (stats.total || 1)) ? 1.0 : 0.1;
            if (type === 'security') profile[i] = 0.7;
        }
        return profile;
    };

    return (
        <div className="flex flex-wrap items-stretch justify-start gap-2">
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="flex-1 min-w-[200px] max-w-[260px]"
            >
                <MetricCard
                    title="Profile Directory"
                    value={stats.total}
                    subValue="Defined RADIUS Groups"
                    color="neutral"
                    icon={<Layers className="w-5 h-5" />}
                    sparklineData={getTimelineProfile('capacity')}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex-1 min-w-[200px] max-w-[260px]"
            >
                <MetricCard
                    title="Active Policies"
                    value={stats.active}
                    subValue="In-Service Groups"
                    color="success"
                    icon={<Activity className="w-5 h-5" />}
                    sparklineData={getTimelineProfile('reliability')}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex-1 min-w-[200px] max-w-[260px]"
            >
                <MetricCard
                    title="QoS Integration"
                    value={`${stats.qosCoverage}%`}
                    subValue="Bandwidth Linked"
                    color="warning"
                    icon={<Zap className="w-5 h-5" />}
                    sparklineData={getTimelineProfile('capacity')}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="flex-1 min-w-[200px] max-w-[260px]"
            >
                <MetricCard
                    title="Security Vault"
                    value={stats.total}
                    subValue="Protected Profiles"
                    color="info"
                    icon={<ShieldCheck className="w-5 h-5" />}
                    sparklineData={getTimelineProfile('security')}
                    className="bg-zinc-900 border-zinc-800 rounded-none h-full"
                    loading={loading}
                />
            </motion.div>
        </div>
    );
}
