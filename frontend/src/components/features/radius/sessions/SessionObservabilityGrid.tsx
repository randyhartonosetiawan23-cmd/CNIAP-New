// [2026-05-14] Antigravity
// CHANGE  : Created SessionObservabilityGrid for industrial telemetry
// REASON  : Consistency with NAS and RADIUS Identity/Policy standards
// IMPACT  : RADIUS Sessions monitoring UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { TrendWidget } from '@/components/ui/TrendWidget';
import { 
    IconUsers, 
    IconActivity, 
    IconBolt, 
    IconNetwork,
    IconArrowUpRight,
    IconArrowDownLeft
} from '@tabler/icons-react';

interface SessionObservabilityGridProps {
    stats: {
        active_sessions: number;
        unique_users_today: number;
        total_traffic: number;
        auth_success_rate: number;
        download_speed: string;
        upload_speed: string;
    };
    loading: boolean;
}

export function SessionObservabilityGrid({
    stats,
    loading
}: SessionObservabilityGridProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-zinc-800/50 border-b border-zinc-800/50">
            <TrendWidget 
                title="Active Orchestration"
                value={stats.active_sessions}
                unit="Sessions"
                trend={2.4}
                icon={<IconUsers size={16} className="text-emerald-500" />}
                data={[120, 140, 135, 150, 165, 155, 170]}
                loading={loading}
                description="Live accounting streams"
                color="live"
            />
            <TrendWidget 
                title="Identity Reach"
                value={stats.unique_users_today}
                unit="Users"
                trend={1.2}
                icon={<IconNetwork size={16} className="text-blue-500" />}
                data={[800, 850, 820, 900, 950, 980, 1020]}
                loading={loading}
                description="Unique principals (24h)"
                color="info"
            />
            <TrendWidget 
                title="Downstream Throughput"
                value={stats.download_speed || '0.0'}
                unit="Mbps"
                trend={5.7}
                icon={<IconArrowDownLeft size={16} className="text-emerald-400" />}
                data={[40, 55, 48, 62, 70, 65, 75]}
                loading={loading}
                description="Aggregated ingress traffic"
                color="success"
            />
            <TrendWidget 
                title="Upstream Throughput"
                value={stats.upload_speed || '0.0'}
                unit="Mbps"
                trend={-0.8}
                icon={<IconArrowUpRight size={16} className="text-blue-400" />}
                data={[15, 18, 14, 20, 22, 19, 21]}
                loading={loading}
                description="Aggregated egress traffic"
                color="info"
            />
        </div>
    );
}
