'use client';

/**
 * Zabbix Graph Widget - CNIAP v2
 * 
 * Displays Zabbix graphs/metrics in dashboard
 * Uses BaseWidget for standardization.
 */

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface ZabbixGraphWidgetProps extends Partial<BaseWidgetProps> {
    className?: string; // Explicitly added as BaseWidgetProps might not have it
}

interface ZabbixGraphData {
    itemId: string;
    name: string;
    values: Array<{
        timestamp: number;
        value: number;
    }>;
    unit: string;
    lastValue: number;
    trend: 'up' | 'down' | 'stable';
}

interface ZabbixGraphResponse {
    available: boolean;
    graphs: ZabbixGraphData[];
    error?: string;
    message?: string;
    note?: string;
}

export function ZabbixGraphWidget(props: ZabbixGraphWidgetProps) {
    const { className, ...baseProps } = props;

    // Use standardized hook — handles available: false from backend gracefully
    const { data: graphs, state, refresh } = useWidgetData<ZabbixGraphData[]>({
        queryKey: ['zabbix-graphs-summary'],
        fetchFn: async () => {
            const result = await apiFetch<ZabbixGraphResponse>('/zabbix/graphs/summary');
            if (!result.available) {
                // Zabbix is down — throw an error that BaseWidget will display
                throw new Error(result.message ?? 'Zabbix monitoring service unavailable');
            }
            return result.graphs ?? [];
        },
        refreshInterval: 30
    });

    const derivedState = useMemo(() => {
        if (state.status === 'idle' && (!graphs || graphs.length === 0)) {
            return {
                ...state,
                status: 'empty' as const,
                error: undefined
            };
        }
        return state;
    }, [state, graphs]);

    return (
        <BaseWidget
            id="zabbix-metrics"
            title="Zabbix Metrics"
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'monitoring',
                colorScheme: 'cyan'
            }}
        >
            <div className="space-y-2">
                {graphs?.map((item) => (
                    <div key={item.itemId} className="px-3 py-2 rounded-lg bg-surface-1/40 border border-[rgba(255,255,255,0.05)] flex items-center justify-between group hover:bg-[rgba(255,255,255,0.05)] transition-colors">
                        <span className="text-xs text-foreground group-hover:text-primary transition-colors">{item.name}</span>
                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "text-sm font-bold tabular-nums",
                                item.trend === 'up' ? "text-emerald-400" :
                                    item.trend === 'down' ? "text-rose-400" : "text-foreground"
                            )}>
                                {item.lastValue.toFixed(1)} {item.unit}
                            </span>
                            {item.trend === 'up' && <TrendingUp className="w-3 h-3 text-emerald-400" />}
                            {item.trend === 'down' && <TrendingDown className="w-3 h-3 text-rose-400" />}
                            {item.trend === 'stable' && <Minus className="w-3 h-3 text-muted-foreground" />}
                        </div>
                    </div>
                ))}
            </div>
        </BaseWidget>
    );
}

export default ZabbixGraphWidget;
