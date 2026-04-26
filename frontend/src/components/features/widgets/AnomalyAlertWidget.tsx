'use client';

/**
 * Anomaly Alert Widget - CNIAP v2
 * 
 * Displays recent anomaly alerts from the AI/ML engine
 * Uses BaseWidget for standardization.
 */

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { AlertTriangle, CheckCircle, Info, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BaseWidgetProps } from '@/types/widget-base';

interface AnomalyAlert {
    id: string;
    timestamp: string;
    severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
    type: string;
    message: string;
    source: string;
    acknowledged: boolean;
}

interface AnomalyAlertWidgetProps extends Partial<BaseWidgetProps> {
    maxItems?: number;
    className?: string;
}

const severityConfig = {
    critical: { icon: AlertCircle, color: 'text-destructive', bg: 'bg-destructive/10', border: 'border-destructive/30' },
    high: { icon: AlertTriangle, color: 'text-warning', bg: 'bg-warning/10', border: 'border-warning/30' },
    medium: { icon: AlertTriangle, color: 'text-warning', bg: 'bg-warning/10', border: 'border-warning/20' },
    low: { icon: Info, color: 'text-info', bg: 'bg-info/10', border: 'border-info/30' },
    info: { icon: CheckCircle, color: 'text-foreground-muted', bg: 'bg-muted/20', border: 'border-border/40' },
};

export function AnomalyAlertWidget(props: AnomalyAlertWidgetProps) {
    const { maxItems = 5, className, ...baseProps } = props;

    const { data: alerts, state, refresh } = useWidgetData<AnomalyAlert[]>({
        queryKey: ['anomaly-alerts', String(maxItems)],
        fetchFn: async () => {
            const data = await apiFetch<{ alerts: AnomalyAlert[] }>('/ai/anomalies/recent');
            return data.alerts?.slice(0, maxItems) || [];
        }
    });

    const derivedState = React.useMemo(() => {
        if (state.status === 'idle' && (!alerts || alerts.length === 0)) {
            return { ...state, status: 'empty' as const, error: undefined };
        }
        return state;
    }, [state, alerts]);

    return (
        <BaseWidget
            id="anomaly-alerts"
            title="Anomaly Alerts"
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'system', // Use category instead of icon
                colorScheme: 'danger'
            }}
        >
            <div className="space-y-2">
                {alerts?.map((alert) => {
                    const config = severityConfig[alert.severity];
                    const Icon = config.icon;
                    return (
                        <div
                            key={alert.id}
                            className={cn(
                                "px-3 py-2 rounded-lg border",
                                config.bg,
                                config.border,
                                alert.acknowledged && "opacity-[0.6]"
                            )}
                        >
                            <div className="flex items-start gap-2">
                                <Icon className={cn("w-4 h-4 mt-0.5 shrink-0", config.color)} />
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs text-foreground truncate">{alert.message}</p>
                                    <p className="text-[10px] text-foreground-muted mt-0.5">
                                        {alert.source} • {new Date(alert.timestamp).toLocaleTimeString()}
                                    </p>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </BaseWidget>
    );
}

export default AnomalyAlertWidget;
