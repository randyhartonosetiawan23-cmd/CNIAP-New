"use client";

import React from 'react';
import { MetricCard } from '@/components/ui/MetricCard';
import { IconRouter as Router, IconActivity as Activity, IconShield as Shield, IconBolt as Zap } from '@tabler/icons-react';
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
    generateSparkline: (val: number, variance?: number) => number[];
}

export function NasStats({ stats, generateSparkline }: NasStatsProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.5 }}
            >
                <MetricCard
                    title="Total NAS"
                    value={stats.total}
                    subValue="Network Assets"
                    color="neutral"
                    icon={<Router className="w-5 h-5" />}
                    sparklineData={generateSparkline(stats.total)}
                    className="bg-white/[0.02] border-white/5 shadow-glow-primary shadow-white/5"
                />
            </motion.div>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.5 }}
            >
                <MetricCard
                    title="Online Status"
                    value={stats.online}
                    subValue={`${stats.online} of ${stats.monitored} active`}
                    color="success"
                    icon={<Activity className="w-5 h-5" />}
                    sparklineData={generateSparkline(stats.online)}
                    className="bg-success/5 border-success/10 shadow-glow-success shadow-success/5"
                />
            </motion.div>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.5 }}
            >
                <MetricCard
                    title="System Alerts"
                    value={stats.offline + stats.degraded}
                    subValue="Issues detected"
                    color={stats.offline > 0 ? "danger" : "warning"}
                    icon={<Shield className="w-5 h-5" />}
                    sparklineData={generateSparkline(stats.offline + stats.degraded, 0.4)}
                    className={stats.offline > 0 ? "bg-destructive/5 border-destructive/10 shadow-glow-danger shadow-destructive/5" : "bg-warning/5 border-warning/10"}
                />
            </motion.div>
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, duration: 0.5 }}
            >
                <MetricCard
                    title="NAS Vendors"
                    value={stats.vendors}
                    subValue="Diverse Hardware"
                    color="info"
                    icon={<Zap className="w-5 h-5" />}
                    sparklineData={generateSparkline(stats.vendors)}
                    className="bg-info/5 border-info/10 shadow-glow-info shadow-info/5"
                />
            </motion.div>
        </div>
    );
}
