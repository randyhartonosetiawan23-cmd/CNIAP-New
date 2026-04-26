'use client';

/**
 * Trend Forecast Widget - CNIAP v2
 * 
 * Shows predicted network trends using Holt-Winters
 * Refactored to use BaseWidget.
 */

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { AlertTriangle, CheckCircle, ArrowRight } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface ForecastData {
    metric: string;
    currentValue: number;
    predictedValue: number;
    predictedTime: string;
    trend: 'increasing' | 'decreasing' | 'stable';
    confidence: number;
    alert: boolean;
    alertMessage?: string;
}

interface TrendForecastWidgetProps extends Partial<BaseWidgetProps> {
    className?: string;
}

function formatValue(value: number, metric: string): string {
    if (metric.includes('bandwidth') || metric.includes('traffic')) {
        const k = 1024;
        const sizes = ['bps', 'Kbps', 'Mbps', 'Gbps'];
        if (value === 0) return '0 bps';
        const i = Math.floor(Math.log(value) / Math.log(k));
        return (value / Math.pow(k, i)).toFixed(1) + ' ' + sizes[Math.min(i, sizes.length - 1)];
    }
    if (metric.includes('percent') || metric.includes('utilization')) {
        return value.toFixed(1) + '%';
    }
    return value.toLocaleString();
}

export function TrendForecastWidget(props: TrendForecastWidgetProps) {
    const { className, ...baseProps } = props;

    const { data: forecasts, state, refresh } = useWidgetData<ForecastData[]>({
        queryKey: ['trend-forecasts'],
        refreshInterval: 300, // 5 min
        fetchFn: async () => {
            const data = await apiFetch<{ forecasts: ForecastData[] }>('/ai/predictions/trend');
            return data.forecasts || [];
        }
    });

    const derivedState = useMemo(() => {
        if (state.status === 'idle' && (!forecasts || forecasts.length === 0)) {
            return { ...state, status: 'empty' as const, error: undefined };
        }
        return state;
    }, [state, forecasts]);

    return (
        <BaseWidget
            id="trend-forecast"
            title="Trend Forecast"
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'analytics',
                colorScheme: 'purple'
            }}
        >
            <div className="space-y-3">
                {forecasts?.map((forecast, idx) => (
                    <div key={idx} className={cn(
                        "p-3 rounded-lg border transition-all hover:bg-[rgba(255,255,255,0.05)]",
                        forecast.alert ? "bg-[rgba(244,63,94,0.1)] border-[rgba(244,63,94,0.3)]" : "bg-surface-1/40 border-[rgba(255,255,255,0.05)]"
                    )}>
                        <div className="flex items-start justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground capitalize font-medium tracking-wide">
                                    {forecast.metric.replace(/_/g, ' ')}
                                </p>
                                <div className="flex items-baseline gap-2 mt-1.5">
                                    <span className="text-lg font-bold text-foreground tabular-nums">
                                        {formatValue(forecast.currentValue, forecast.metric)}
                                    </span>
                                    <ArrowRight className="w-3 h-3 text-muted-foreground opacity-[0.5]" />
                                    <span className={cn(
                                        "text-sm font-semibold tabular-nums",
                                        forecast.trend === 'increasing' ? "text-emerald-400" :
                                            forecast.trend === 'decreasing' ? "text-rose-400" : "text-muted-foreground"
                                    )}>
                                        {formatValue(forecast.predictedValue, forecast.metric)}
                                    </span>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="text-[10px] text-muted-foreground font-mono bg-[rgba(255,255,255,0.05)] px-1.5 py-0.5 rounded">+{forecast.predictedTime}</span>
                                <div className="flex items-center justify-end gap-1.5 mt-2">
                                    <span className="text-[10px] text-muted-foreground">
                                        {(forecast.confidence * 100).toFixed(0)}% conf
                                    </span>
                                    {forecast.alert ? (
                                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                                    ) : (
                                        <CheckCircle className="w-3.5 h-3.5 text-emerald-400 alpha-80" />
                                    )}
                                </div>
                            </div>
                        </div>
                        {forecast.alert && forecast.alertMessage && (
                            <div className="mt-2 pt-2 border-t border-[rgba(244,63,94,0.2)] flex items-center gap-2">
                                <AlertTriangle className="w-3 h-3 text-rose-400" />
                                <p className="text-[10px] text-rose-300 font-medium">{forecast.alertMessage}</p>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </BaseWidget>
    );
}

export default TrendForecastWidget;
