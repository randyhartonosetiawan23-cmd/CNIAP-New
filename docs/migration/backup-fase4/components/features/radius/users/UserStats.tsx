import React from 'react';
import { 
    IconUserCircle as UserCircle,
    IconActivity as Activity,
    IconShieldLock as ShieldLock
} from '@tabler/icons-react';
import { IndustrialMetricCard } from '@/components/ui/IndustrialMetricCard';
import { motion } from 'framer-motion';

interface UserStatsProps {
    stats: {
        total: number;
        active: number;
        restricted: number;
        compliance: number;
        recentProvisioning: number;
    };
    loading: boolean;
}

export function UserStats({ stats, loading }: UserStatsProps) {
    const cards = [
        {
            title: "Registry population",
            value: stats.total,
            subValue: "Total identities",
            icon: <UserCircle stroke={2.5} size={18} />,
            color: "neutral" as const
        },
        {
            title: "Active identities",
            value: stats.active,
            subValue: "Online sessions",
            icon: <Activity stroke={2.5} size={18} />,
            color: "success" as const
        },
        {
            title: "Access restricted",
            value: stats.restricted,
            subValue: "Disabled accounts",
            icon: <ShieldLock stroke={2.5} size={18} />,
            color: "warning" as const
        },
        {
            title: "Registry integrity",
            value: `${stats.compliance}%`,
            subValue: "Policy compliant",
            icon: <ShieldLock stroke={2.5} size={18} />,
            color: "info" as const
        },
        {
            title: "Recent registration",
            value: stats.recentProvisioning,
            subValue: "Last 24 hours",
            icon: <UserCircle stroke={2.5} size={18} />,
            color: "neutral" as const
        }
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {cards.map((card, idx) => (
                <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                >
                    <IndustrialMetricCard
                        title={card.title}
                        value={card.value}
                        subValue={card.subValue}
                        icon={card.icon}
                        color={card.color}
                        loading={loading}
                        className="h-full border-none"
                    />
                </motion.div>
            ))}
        </div>
    );
}
