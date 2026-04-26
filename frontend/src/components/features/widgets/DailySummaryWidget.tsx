'use client';

/**
 * Daily Summary Widget - CNIAP v2
 * 
 * Shows daily traffic and usage summary
 * Uses BaseWidget for standardization.
 */

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { Calendar, TrendingUp, TrendingDown, Activity } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface DailySummary {
    date: string;
    totalTraffic: number;
    activeUsers: number;
    peakBandwidth: number;
    incidents: number;
    trend: 'up' | 'down' | 'stable';
    changePercent: number;
}

interface DailySummaryWidgetProps extends Partial<BaseWidgetProps> {
    className?: string;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function DailySummaryWidget(props: DailySummaryWidgetProps) {
    const { className, ...baseProps } = props;

    const { data, state, refresh } = useWidgetData<DailySummary>({
        queryKey: ['daily-summary'],
        fetchFn: async () => apiFetch<DailySummary>('/analytics/daily'),
        refreshInterval: 300 // 5 min
    });

    const derivedState = useMemo(() => {
        if (state.status === 'idle' && !data) {
            return { ...state, status: 'empty' as const, error: undefined };
        }
        return state;
    }, [state, data]);

    const TrendIcon = data?.trend === 'up' ? TrendingUp : data?.trend === 'down' ? TrendingDown : Activity;
    const trendColor = data?.trend === 'up' ? 'text-emerald-400' : data?.trend === 'down' ? 'text-rose-400' : 'text-muted-foreground';

    return (
        <BaseWidget
            id="daily-summary"
            title="Daily Summary"
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'analytics',
                colorScheme: 'indigo'
            }}
            action={
                <div className="flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider opacity-[0.6]">
                    <Calendar className="w-3 h-3" />
                    <span>{data?.date || 'Today'}</span>
                </div>
            }
        >
            {data && (
                <div className="flex flex-col h-full justify-between">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="px-3 py-2 rounded bg-surface-1/40 border border-[rgba(255,255,255,0.05)]">
                            <p className="text-[10px] text-foreground-muted uppercase tracking-wider">Total Traffic</p>
                            <p className="text-lg font-bold text-foreground">{formatBytes(data.totalTraffic)}</p>
                        </div>
                        <div className="px-3 py-2 rounded bg-surface-1/40 border border-[rgba(255,255,255,0.05)]">
                            <p className="text-[10px] text-foreground-muted uppercase tracking-wider">Active Users</p>
                            <p className="text-lg font-bold text-foreground">{data.activeUsers.toLocaleString()}</p>
                        </div>
                        <div className="px-3 py-2 rounded bg-surface-1/40 border border-[rgba(255,255,255,0.05)]">
                            <p className="text-[10px] text-foreground-muted uppercase tracking-wider">Peak Bandwidth</p>
                            <p className="text-lg font-bold text-foreground">{formatBytes(data.peakBandwidth)}/s</p>
                        </div>
                        <div className="px-3 py-2 rounded bg-surface-1/40 border border-[rgba(255,255,255,0.05)]">
                            <p className="text-[10px] text-foreground-muted uppercase tracking-wider">Incidents</p>
                            <p className="text-lg font-bold text-foreground">{data.incidents}</p>
                        </div>
                    </div>

                    <div className={cn("flex items-center gap-1 mt-3 text-xs pt-3 border-t border-[rgba(255,255,255,0.05)]", trendColor)}>
                        <TrendIcon className="w-3.5 h-3.5" />
                        <span>{data.changePercent}% vs yesterday</span>
                    </div>
                </div>
            )}
        </BaseWidget>
    );
}

export default DailySummaryWidget;
