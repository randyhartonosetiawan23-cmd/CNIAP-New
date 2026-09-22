// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make the Session observability grid the shared four-column KPI layer.
// REASON  : The route rendered tab-specific MetricCard branches while the reusable grid contained fabricated trend samples and was never mounted.
// IMPACT  : Session KPI presentation only; values remain supplied by the existing route state and no API behavior changes.
// REF     : RADIUS-SESSIONS-NAS-STRUCTURE-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Match the NAS KPI grid padding and compact mobile column contract.
// REASON  : Runtime comparison found Session cards starting at a different horizontal inset and stacking one per row on mobile.
// IMPACT  : Session KPI grid geometry only; metric values and loading state remain unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized SessionObservabilityGrid to use Carbon icons (UserMultiple, ConnectionTwoWay, Download, Upload) and gap-2 spacing.
// REASON : Consistency with NAS visual layout system and CNIAP-wide standard.
// IMPACT : RADIUS Sessions telemetry dashboard grid.
// REF : BORDER-RADIUS-HARMONIZATION-2

"use client";

import React from 'react';
import { TrendWidget, type TrendWidgetProps } from '@/components/ui/TrendWidget';
import {
 UserMultiple,
 ConnectionTwoWay,
 Download,
 Upload
} from '@/lib/icons/carbon';

export interface SessionMetric {
  id: string;
  title: string;
  value: string | number;
  icon: React.ReactNode;
  description?: string;
  color?: TrendWidgetProps['color'];
}

interface SessionObservabilityGridProps {
 stats: {
 active_sessions: number;
 unique_users_today: number;
 total_traffic: number;
 auth_success_rate: number;
 download_speed: string;
  upload_speed: string;
  };
  loading: boolean;
  metrics?: SessionMetric[];
}

export function SessionObservabilityGrid({
  stats,
  loading,
  metrics
}: SessionObservabilityGridProps) {
  const defaultMetrics: SessionMetric[] = [
  {
  id: 'active-sessions',
  title: 'Active sessions',
  value: stats.active_sessions,
  icon: <UserMultiple size={16} />,
  description: 'Live accounting streams',
  color: 'live'
  },
  {
  id: 'unique-users',
  title: 'Identity reach',
  value: stats.unique_users_today,
  icon: <ConnectionTwoWay size={16} />,
  description: 'Unique principals (24h)',
  color: 'info'
  },
  {
  id: 'download-traffic',
  title: 'Downstream traffic',
  value: stats.download_speed,
  icon: <Download size={16} />,
  description: 'Aggregated output octets',
  color: 'success'
  },
  {
  id: 'upload-traffic',
  title: 'Upstream traffic',
  value: stats.upload_speed,
  icon: <Upload size={16} />,
  description: 'Aggregated input octets',
  color: 'info'
  }
  ];

  const visibleMetrics = metrics ?? defaultMetrics;

  return (
   <div data-ui-contract="session-observability-grid" className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-4 md:p-4">
  {visibleMetrics.map((metric) => (
  <div key={metric.id} className="min-h-[118px] [&>div]:h-full">
  <TrendWidget
  title={metric.title}
  value={metric.value}
  icon={metric.icon}
  loading={loading}
  description={metric.description}
  color={metric.color ?? 'neutral'}
  valueClassName="text-[22px]"
  />
  </div>
  ))}
  </div>
  );
}
