'use client';

/**
 * Engine Stats Widget - CNIAP v2
 * 
 * Shows Rust/Go engine performance metrics using BaseWidget
 */

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { Cpu, Activity, Zap, HardDrive } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BaseWidgetProps } from '@/types/widget-base';

interface EngineStats {
    rust: {
        status: 'healthy' | 'degraded' | 'down';
        flowsPerSec: number;
        memoryMb: number;
        cpuPercent: number;
        uptime: string;
    };
    go: {
        status: 'healthy' | 'degraded' | 'down';
        activeGoroutines: number;
        snmpPollRate: number;
        memoryMb: number;
        uptime: string;
    };
}

const statusColors = {
    healthy: 'bg-emerald-500',
    degraded: 'bg-amber-500',
    down: 'bg-red-500',
};

export function EngineStatsWidget(props: Partial<BaseWidgetProps>) {
    const { data: stats, state, refresh } = useWidgetData<EngineStats>({
        queryKey: ['engine-stats'],
        fetchFn: async () => apiFetch<EngineStats>('/monitoring/engines/stats'),
        refreshInterval: 10
    });

    return (
        <BaseWidget
            id="engine-stats"
            title="Engine Performance"
            {...props}
            state={state}
            onRefresh={refresh}
            config={{
                ...props.config,
                icon: Zap,
                description: "Real-time engine performance"
            } as any /* eslint-disable-line @typescript-eslint/no-explicit-any */}
        >
            {stats && (
                <div className="space-y-4">
                    {/* Rust Engine */}
                    <div className="p-3 rounded-lg bg-surface-1/40 border border-[rgba(255,255,255,0.05)]">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                                <span className={cn("w-2 h-2 rounded-full shadow-[0_0_8px_currentColor]", statusColors[stats.rust.status])} />
                                <span className="text-xs font-medium text-foreground">Rust Engine</span>
                            </div>
                            <span className="text-[10px] text-foreground-muted bg-[rgba(255,255,255,0.05)] px-2 py-0.5 rounded-full">{stats.rust.uptime}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="p-2 rounded bg-[rgba(0,0,0,0.2)]">
                                <Activity className="w-3 h-3 mx-auto text-indigo-400 mb-1" />
                                <p className="text-xs font-bold text-foreground">{stats.rust.flowsPerSec.toLocaleString()}</p>
                                <p className="text-[9px] text-foreground-muted uppercase tracking-wider">flows/s</p>
                            </div>
                            <div className="p-2 rounded bg-[rgba(0,0,0,0.2)]">
                                <Cpu className="w-3 h-3 mx-auto text-cyan-400 mb-1" />
                                <p className="text-xs font-bold text-foreground">{stats.rust.cpuPercent}%</p>
                                <p className="text-[9px] text-foreground-muted uppercase tracking-wider">CPU</p>
                            </div>
                            <div className="p-2 rounded bg-[rgba(0,0,0,0.2)]">
                                <HardDrive className="w-3 h-3 mx-auto text-emerald-400 mb-1" />
                                <p className="text-xs font-bold text-foreground">{stats.rust.memoryMb} MB</p>
                                <p className="text-[9px] text-foreground-muted uppercase tracking-wider">RAM</p>
                            </div>
                        </div>
                    </div>

                    {/* Go Engine */}
                    <div className="p-3 rounded-lg bg-surface-1/40 border border-[rgba(255,255,255,0.05)]">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                                <span className={cn("w-2 h-2 rounded-full shadow-[0_0_8px_currentColor]", statusColors[stats.go.status])} />
                                <span className="text-xs font-medium text-foreground">Go Engine</span>
                            </div>
                            <span className="text-[10px] text-foreground-muted bg-[rgba(255,255,255,0.05)] px-2 py-0.5 rounded-full">{stats.go.uptime}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="p-2 rounded bg-[rgba(0,0,0,0.2)]">
                                <Activity className="w-3 h-3 mx-auto text-indigo-400 mb-1" />
                                <p className="text-xs font-bold text-foreground">{stats.go.activeGoroutines}</p>
                                <p className="text-[9px] text-foreground-muted uppercase tracking-wider">routines</p>
                            </div>
                            <div className="p-2 rounded bg-[rgba(0,0,0,0.2)]">
                                <Zap className="w-3 h-3 mx-auto text-amber-400 mb-1" />
                                <p className="text-xs font-bold text-foreground">{stats.go.snmpPollRate.toLocaleString()}</p>
                                <p className="text-[9px] text-foreground-muted uppercase tracking-wider">Polls/s</p>
                            </div>
                            <div className="p-2 rounded bg-[rgba(0,0,0,0.2)]">
                                <HardDrive className="w-3 h-3 mx-auto text-emerald-400 mb-1" />
                                <p className="text-xs font-bold text-foreground">{stats.go.memoryMb} MB</p>
                                <p className="text-[9px] text-foreground-muted uppercase tracking-wider">RAM</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </BaseWidget>
    );
}

export default EngineStatsWidget;
