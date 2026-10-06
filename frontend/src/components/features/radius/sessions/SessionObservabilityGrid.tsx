'use client';

import React from 'react';
import { TrendWidget, type TrendWidgetProps } from '@/components/ui/TrendWidget';

export interface SessionMetric {
  id: string;
  title: string;
  value: string | number;
  icon: React.ReactNode;
  description?: string;
  color?: TrendWidgetProps['color'];
}
interface SessionObservabilityGridProps {
  loading: boolean;
  metrics: SessionMetric[];
}

export function SessionObservabilityGrid({ loading, metrics }: SessionObservabilityGridProps) {
  return <div data-ui-contract="session-observability-grid" className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-4 md:p-4">
    {metrics.map((metric) => <div key={metric.id} data-testid="session-metric-card" className="min-h-[96px] [&>div]:h-full [&>div]:min-h-[96px] [&>div]:gap-2 sm:min-h-[118px] sm:[&>div]:min-h-[118px] sm:[&>div]:gap-4">
      <TrendWidget title={metric.title} value={metric.value} icon={metric.icon} loading={loading}
        description={metric.description} color={metric.color ?? 'neutral'} valueClassName="text-[22px]" />
    </div>)}
  </div>;
}
