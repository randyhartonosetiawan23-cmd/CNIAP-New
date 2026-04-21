"use client";

import React from 'react';
import { SLAWidget } from './SLAWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { AIInsightsPanel } from './AIInsightsPanel';
import { ExternalSystemsStatus } from './ExternalSystemsStatus';
import { QuickActionsPanel } from './QuickActionsPanel';
import { BaseWidgetProps } from '@/types/widget-base';

/**
 * Adapter for SLAWidget to be used in WidgetRegistry
 */
export function SLARegistryWidget({ config, ...props }: BaseWidgetProps) {
    const title = config?.title || props.title || "Network Availability";
    const target = (config as any)?.target || 99.9;
    
    // Destructure title to avoid passing it twice
    const { title: _ignored, ...otherProps } = props;

    const { data, state } = useWidgetData<any>({
        queryKey: ['sla-data', title],
        refreshInterval: config?.refreshInterval || 60,
        fetchFn: async () => {
            const summary = await apiFetch<any>('/analytics/executive-summary');
            return {
                current: summary?.health_score || 99.9,
                history: [99.8, 99.85, 99.9, 99.88, 99.92, summary?.health_score || 99.9],
                trend: 0.02
            };
        }
    });

    return (
        <SLAWidget
            title={title}
            current={data?.current || 99.9}
            target={target}
            trend={data?.trend}
            history={data?.history}
            loading={state.status === 'loading'}
            {...otherProps}
        />
    );
}

/**
 * Adapter for AIInsightsPanel
 */
export function AIInsightsRegistryWidget({ config, ...props }: BaseWidgetProps) {
    return (
        <AIInsightsPanel 
            maxInsights={(config as any)?.limit || 5} 
            {...props} 
        />
    );
}

/**
 * Adapter for ExternalSystemsStatus
 */
export function ExternalSystemsRegistryWidget({ config, ...props }: BaseWidgetProps) {
    return <ExternalSystemsStatus />;
}

/**
 * Adapter for QuickActionsPanel
 */
export function QuickActionsRegistryWidget({ config, ...props }: BaseWidgetProps) {
    return <QuickActionsPanel />;
}
