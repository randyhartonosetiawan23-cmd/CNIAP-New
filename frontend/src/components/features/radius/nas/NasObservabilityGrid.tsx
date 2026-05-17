// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Migrated NasObservabilityGrid from @tabler/icons-react → @carbon/icons-react
// REASON  : ADR-008 Total Carbon compliance
// IMPACT  : NAS observability widget icons
// REF     : ADR-008

"use client";

import React from 'react';
import {
    Activity,
    UserMultiple,
    DataShare,
    WarningAlt,
    BareMetalServer
} from '@carbon/icons-react';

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

    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Changed sessionsColor to be neutral when active sessions count is 0.
    // REASON  : 0 active sessions is a normal idle state in small/lab networks.
    //           High-alert red for 0 sessions causes unnecessary panic to operators.
    // IMPACT  : NasObservabilityGrid active sessions color indicator
    const sessionTrendNum = parseFloat(sessionsChange);
    const sessionsColor: 'success' | 'danger' | 'neutral' =
        stats.sessions > 0 ? 'success' : 'neutral';

    // Validate Bandwidth State
    const trafficTrendNum = parseFloat(trafficChange);
    const bandwidthColor: 'live' | 'neutral' = parseFloat(stats.throughput) > 0 ? 'live' : 'neutral';

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-1.5 px-4 pt-1 pb-2 bg-transparent">
            <TrendWidget
                title="Registered NAS Nodes"
                value={stats.total.toLocaleString()}
                icon={<BareMetalServer />}
                color="neutral"
                description={`${stats.online}/${stats.total} online`}
            />
            <TrendWidget
                title="Bandwidth Monitoring"
                value={stats.throughput}
                trend={trafficTrendNum}
                icon={<DataShare />}
                color={bandwidthColor}
                data={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="RADIUS Sessions"
                value={stats.sessions.toLocaleString()}
                trend={sessionTrendNum}
                icon={<UserMultiple />}
                color={sessionsColor}
                data={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
            />
            <TrendWidget
                title="Latency Alerts"
                value={stats.degraded.toString()}
                icon={<WarningAlt />}
                color={alertColor}
            />
            <TrendWidget
                title="Uptime (SLA 24h)"
                value={`${stats.availability.toFixed(2)}%`}
                icon={<Activity />}
                color={slaColor}
            />
        </div>
    );
}
