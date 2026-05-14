// [2026-05-09] Antigravity
// CHANGE  : Created NasObservabilityGrid (Splunk-inspired event monitoring)
// REASON  : Implement high-density trend visualization for real-time infrastructure observability
// IMPACT  : NAS operational monitoring UX
// REF     : NOC-OPERATIONAL-REDSIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
    IconActivity as Activity,
    IconUsers as Users,
    IconArrowUpRight as ArrowUpRight,
    IconAlertCircle as AlertCircle,
    IconWaveSine as WaveSine
} from '@tabler/icons-react';

import { TrendWidget } from '@/components/ui/TrendWidget';

interface NasObservabilityGridProps {
    stats: {
        total: number;
        online: number;
        offline: number;
        degraded: number;
        sessions: number;
        throughput: string;
        failedAuth: number;
        availability: number;
    };
    telemetryTrend?: {
        auth?: number[];
        traffic?: number[];
        sessions?: number[];
        incidents?: number[];
        loss?: number[];
    };
    trafficChange?: string;
    sessionsChange?: string;
}

export function NasObservabilityGrid({ stats, telemetryTrend, trafficChange = "0.0", sessionsChange = "0.0" }: NasObservabilityGridProps) {
    // Dynamic logic for color signaling
    const slaColor: 'success' | 'warning' | 'danger' =
        stats.availability >= 99.9 ? 'success' :
            stats.availability >= 98.0 ? 'warning' : 'danger';

    const alertColor: 'danger' | 'neutral' = stats.degraded > 0 ? 'danger' : 'neutral';

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 bg-zinc-900 border-b border-zinc-800">
            <TrendWidget
                title="Total NAS Assets"
                value={stats.total.toLocaleString()}
                icon={<Activity />}
                color="neutral"
                description={`${stats.online}/${stats.total} online`}
            />
            <TrendWidget
                title="Network Traffic"
                value={stats.throughput}
                trend={parseFloat(trafficChange)}
                icon={<ArrowUpRight />}
                color="live"
                data={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Active Sessions"
                value={stats.sessions.toLocaleString()}
                trend={parseFloat(sessionsChange)}
                icon={<Users />}
                color="success"
                data={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Degraded Nodes"
                value={stats.degraded.toString()}
                icon={<AlertCircle />}
                color={alertColor}
            />
            <TrendWidget
                title="Availability (24h)"
                value={`${stats.availability.toFixed(2)}%`}
                icon={<WaveSine />}
                color={slaColor}
            />
        </div>
    );
}
