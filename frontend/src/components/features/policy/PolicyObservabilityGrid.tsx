// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized PolicyObservabilityGrid to use IBM Carbon icons (Security, Chemistry, Globe, Flash) to match NOC design systems.
// REASON  : User requested complete visual parity across CNIAP interface.
// IMPACT  : Policy Engine monitoring section aesthetics.
// REF     : none

"use client";

import React from 'react';
import { TrendWidget } from '@/components/ui/TrendWidget';
import { 
    Security as IconShieldLock, 
    Chemistry as IconTestPipe, 
    Globe as IconWorld,
    Flash as IconZap
} from '@carbon/icons-react';
import type { PolicyStats } from '@/services/policy-api';

interface PolicyObservabilityGridProps {
    stats: PolicyStats;
    loading: boolean;
}

export function PolicyObservabilityGrid({
    stats,
    loading
}: PolicyObservabilityGridProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-1.5 p-2 bg-transparent">
            <TrendWidget 
                title="Active Governance"
                value={stats.active_rules}
                unit="Rules"
                trend={0}
                icon={<IconShieldLock size={16} className="text-emerald-500" />}
                data={[30, 40, 35, 50, 49, 60, 70]}
                loading={loading}
                description={`${stats.total_rules} rules in registry`}
            />
            <TrendWidget 
                title="Rule Throughput"
                value={stats.total_hits}
                unit="Hits"
                trend={12.5}
                icon={<IconZap size={16} className="text-amber-500" />}
                data={[2000, 3500, 4200, 3800, 4500, 5200, 6000]}
                loading={loading}
                description="Aggregated hit count (24h)"
            />
            <TrendWidget 
                title="Sandbox Experiments"
                value={stats.ab_tests_running}
                unit="A/B Tests"
                trend={0}
                icon={<IconTestPipe size={16} className="text-blue-500" />}
                data={[1, 2, 2, 3, 2, 4, 3]}
                loading={loading}
                description="Rules in parallel testing"
            />
            <TrendWidget 
                title="Operational Scopes"
                value={Object.keys(stats.scopes_distribution || {}).length || 0}
                unit="Scopes"
                trend={0}
                icon={<IconWorld size={16} className="text-zinc-500" />}
                data={[4, 4, 4, 4, 5, 5, 5]}
                loading={loading}
                description="Enforcement domains configured"
            />
        </div>
    );
}
