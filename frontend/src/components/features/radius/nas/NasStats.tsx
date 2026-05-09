// [2026-05-04] Antigravity
// CHANGE  : Refactored NasStats to use shared IndustrialMetricCard
// REASON  : Eliminate duplication and ensure absolute visual consistency across management modules
// IMPACT  : NAS Inventory stats row
// REF     : UI-UX-CONSOLIDATION

"use client";

import React from 'react';
import { IndustrialMetricCard } from '@/components/ui/IndustrialMetricCard';
import { 
    IconServer as Server, 
    IconActivity as Activity, 
    IconAlertTriangle as Alert, 
    IconRadar as Radar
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
    const faultCount = stats.offline + stats.degraded;
    const faultColor = stats.offline > 0 ? "danger" : stats.degraded > 0 ? "warning" : "success";

    const cards = [
        {
            title: "Fleet Online Integrity",
            value: `${stats.online}\u00a0/\u00a0${stats.total}`,
            subValue: "Current Online Node Density",
            icon: <Server />,
            color: (stats.online === stats.total && stats.total > 0 ? "success" : stats.online > 0 ? "warning" : "neutral") as "success" | "warning" | "neutral"
        },
        {
            title: "Operational Reliability",
            value: `${stats.reliability}%`,
            subValue: `${stats.monitored} Validated Monitoring Points`,
            icon: <Activity />,
            color: (stats.reliability >= 99 ? "success" : stats.reliability >= 80 ? "warning" : "danger") as "success" | "warning" | "danger"
        },
        {
            title: "Active Fault Propagation",
            value: faultCount,
            subValue: faultCount === 0 ? "Zero Active Faults Detected" : `${stats.offline} Offline · ${stats.degraded} Degraded States`,
            icon: <Alert />,
            color: faultColor as "success" | "warning" | "danger"
        },
        {
            title: "Monitoring Saturation",
            value: `${stats.coverage}%`,
            subValue: stats.unmanaged > 0 ? `${stats.unmanaged} Unmanaged Infrastructure Nodes` : "Full Fleet Telemetry Sync",
            icon: <Radar />,
            color: (stats.coverage === 100 ? "success" : stats.coverage >= 80 ? "warning" : "danger") as "success" | "warning" | "danger"
        },
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((card, idx) => (
                <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.1 }}
                >
                    <IndustrialMetricCard
                        title={card.title}
                        value={card.value}
                        subValue={card.subValue}
                        icon={card.icon}
                        color={card.color}
                        className="h-full border-none"
                    />
                </motion.div>
            ))}
        </div>
    );
}
