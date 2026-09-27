// [DATE: 2026-09-23] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Harmonize NasObservabilityGrid with shared enterprise surface and text tokens.
// REASON  : Eliminate hardcoded zinc-950/900 backgrounds so observability cards remain legible across Midnight and Dawn themes.
// IMPACT  : NAS observability KPI card surface, border, and typography presentation only.
// REF     : NAS-UIX-POLISH-ENTERPRISE-2026-09-23

// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Repositioned NAS SLA windows into a compact SLA Posture panel with per-period semantic status.
// REASON : The previous full-width SLA strip competed with live KPI cards and made historical SLA windows look like primary realtime metrics.
// IMPACT : Frontend NAS observability layout, SLA readability, and operator scan hierarchy.
// REF : NAS-SLA-POSTURE-UX-2026-07-05

// [2026-05-25] Codex
// CHANGE : Tightened observability card geometry and spacing so the summary row reads as one coherent operational surface.
// REASON : Make the KPI strip easier to scan without adding visual noise or decorative motion.
// IMPACT : NasObservabilityGrid and TrendWidget card presentation.
// REF : NAS-OBSERVABILITY-POLISH-2026-05-25

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import {
 BareMetalServer,
 UserMultiple as Users,
 ArrowUpRight,
 Warning as AlertCircle,
 Time
} from '@/lib/icons/carbon';

interface TrendWidgetProps {
 title: string;
 value: string;
 change?: string;
 negativeIsBad?: boolean;
 icon: React.ReactNode;
 color: 'success' | 'info' | 'live' | 'warning' | 'danger' | 'neutral';
 sparklineData?: number[];
 subInfo?: string;
}

function TrendWidget({ title, value, change: _change, negativeIsBad: _negativeIsBad = false, icon, color, sparklineData, subInfo }: TrendWidgetProps) {
 const colors = {
    success: 'text-emerald-400', // Emerald: Healthy/Sessions
    info: 'text-sky-400',       // Sky: Metrics/Info
    live: 'text-sky-400',       // Sky: Positive network throughput
    warning: 'text-amber-400',   // Amber: Warning
    danger: 'text-rose-400',     // Rose: Critical
    neutral: 'text-foreground'   // Primary Foreground
 };

 const iconColors = {
    success: 'text-emerald-400/70',
    info: 'text-sky-400/70',
    live: 'text-sky-400/70',
    warning: 'text-amber-400/70',
    danger: 'text-rose-400/70',
    neutral: 'text-muted-foreground'
 };

  return (
    <div className="flex min-h-[118px] flex-col gap-4 rounded-none border border-border bg-surface-1/70 p-3 transition-colors hover:bg-surface-1 hover:border-border-strong">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={cn(iconColors[color])}>
            {React.cloneElement(icon as React.ReactElement, { size: 16 } as React.SVGProps<SVGSVGElement>)}
          </span>
          <span className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground">
            {title}
          </span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-5">
        <div className="flex flex-col gap-1">
          <span className={cn("text-[22px] font-bold tabular-nums leading-none", color === 'neutral' ? 'text-foreground' : colors[color])}>
            {value}
          </span>
          {subInfo && (
            <span className="text-[10px] text-muted-foreground font-medium tabular-nums whitespace-nowrap">
              {subInfo}
            </span>
          )}
        </div>

        {sparklineData && sparklineData.length > 1 && (
          <div className="flex-1 h-8 max-w-[88px] relative opacity-70">
            {(() => {
              // [2026-08-18]
              // CHANGE : Smooth Catmull-Rom cubic bezier curve with subtle gradient area fill for observability sparklines.
              // REASON : Eliminates jagged line segments and renders enterprise-grade smooth diurnal telemetry waves.
              // IMPACT : Visual clarity and premium aesthetic across all KPI cards.
              // REF : NAS-OBSERVABILITY-SMOOTH-CURVE-2026-08-18
              const data = sparklineData!.map(value => Number.isFinite(value) ? value : 0);
              const minVal = Math.min(...data);
              const maxVal = Math.max(...data);
              const range = maxVal - minVal;
              const points = data.map((d, i) => {
                const x = (i / (data.length - 1)) * 100;
                const normalized = range > 0 ? (d - minVal) / range : 0.5;
                const y = 35 - normalized * 28;
                return { x, y };
              });

              if (points.length < 2) return null;

              let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
              for (let i = 0; i < points.length - 1; i++) {
                const p0 = points[Math.max(0, i - 1)];
                const p1 = points[i];
                const p2 = points[i + 1];
                const p3 = points[Math.min(points.length - 1, i + 2)];

                const cp1x = p1.x + (p2.x - p0.x) / 6;
                const cp1y = p1.y + (p2.y - p0.y) / 6;
                const cp2x = p2.x - (p3.x - p1.x) / 6;
                const cp2y = p2.y - (p3.y - p1.y) / 6;

                linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
              }

              const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} 38 L ${points[0].x.toFixed(1)} 38 Z`;
              const gradId = `kpi-grad-${title.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

              return (
                <svg aria-hidden="true" focusable="false" className="w-full h-full overflow-visible" viewBox="0 0 100 40" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <path
                    d={areaPath}
                    fill={`url(#${gradId})`}
                    className={cn(colors[color])}
                  />
                  <path
                    d={linePath}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={cn(colors[color])}
                  />
                </svg>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
}

interface NasObservabilityGridProps {
 stats: {
 total: number;
 monitored: number;
 online: number;
 offline: number;
 reachable: number;
 unreachable: number;
 unknown: number;
 degraded: number;
 sessions: number;
 throughput: string;
 failedAuth: number;
 availability: number | null;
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
 const safeStats = {
 total: stats.total ?? 0,
 monitored: stats.monitored ?? 0,
 online: stats.online ?? 0,
 offline: stats.offline ?? 0,
 reachable: stats.reachable ?? 0,
 unreachable: stats.unreachable ?? 0,
 unknown: stats.unknown ?? 0,
 degraded: stats.degraded ?? 0,
 sessions: stats.sessions ?? 0,
 throughput: stats.throughput ?? '0 bps',
 failedAuth: stats.failedAuth ?? 0,
  availability: stats.availability,
 };

 // Dynamic logic for color signaling
  // [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Render absent reachability telemetry as a neutral no-data state.
  // REASON  : Zero monitored devices cannot establish either healthy or failed fleet reachability.
  // IMPACT  : NAS KPI copy and semantic color only.
  // REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
  const slaColor: 'success' | 'warning' | 'danger' | 'neutral' =
  safeStats.availability === null ? 'neutral' :
  safeStats.availability >= 99.9 ? 'success' :
  safeStats.availability >= 98.0 ? 'warning' : 'danger';

 // [2026-06-01] Codex
 // CHANGE : Reframed the fourth KPI card around explicit unreachable nodes, with unknown counts kept secondary.
 // REASON : Operators need the summary strip to reflect actual reachability failures without conflating them with degraded latency.
 // IMPACT : NAS observability cards, severity color mapping, and screenshot-level semantic accuracy.
 // REF : frontend/src/app/radius/nas/page.tsx
 const alertColor: 'danger' | 'warning' | 'neutral' =
 safeStats.unreachable > 0 ? 'danger' :
 safeStats.unknown > 0 ? 'warning' : 'neutral';

 // Dynamic sessions color depending on active sessions count and trend drops
 const sessionsChangeNum = parseFloat(sessionsChange);
 const sessionsColor: 'success' | 'warning' | 'danger' | 'neutral' =
 safeStats.sessions === 0 && sessionsChangeNum < 0 ? 'danger' :
 sessionsChangeNum < 0 ? 'warning' :
 safeStats.sessions > 0 ? 'success' : 'neutral';

 // Dynamic traffic color depending on current throughput and trend drops
 const trafficChangeNum = parseFloat(trafficChange);
 const hasNoTraffic = safeStats.throughput.startsWith('0.0') || safeStats.throughput === '0 bps';
 const trafficColor: 'live' | 'warning' | 'danger' | 'neutral' =
 hasNoTraffic && trafficChangeNum < 0 ? 'danger' :
 trafficChangeNum < 0 ? 'warning' :
 !hasNoTraffic ? 'live' : 'neutral';

 return (
 <>
      <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 md:p-4">
        <TrendWidget
          title="Registered NAS"
          value={safeStats.total.toLocaleString()}
          icon={<BareMetalServer />}
          color="neutral"
          subInfo={`${safeStats.online}/${safeStats.monitored || 0} monitored online`}
        />
        <TrendWidget
          title="Aggregated Traffic"
          value={safeStats.throughput}
          icon={<ArrowUpRight />}
          color={trafficColor}
          subInfo={!Number.isNaN(trafficChangeNum) && trafficChangeNum !== 0 ? `${trafficChangeNum > 0 ? '+' : ''}${trafficChange}% vs prev hr` : 'Current telemetry sample'}
          sparklineData={telemetryTrend?.traffic || [0, 0, 0, 0, 0]}
        />
        <TrendWidget
          title="Active Sessions"
          value={safeStats.sessions.toLocaleString()}
          icon={<Users />}
          color={sessionsColor}
          subInfo={!Number.isNaN(sessionsChangeNum) && sessionsChangeNum !== 0 ? `${sessionsChangeNum > 0 ? '+' : ''}${sessionsChange}% vs prev hr` : 'Active subscriber count'}
          sparklineData={telemetryTrend?.sessions || [0, 0, 0, 0, 0]}
        />
        <TrendWidget
          title="Unreachable Nodes"
          value={safeStats.unreachable.toString()}
          icon={<AlertCircle />}
          color={alertColor}
          subInfo={
            safeStats.unreachable > 0
              ? `${safeStats.unreachable} node${safeStats.unreachable === 1 ? '' : 's'} unreachable`
              : safeStats.unknown > 0
                ? `${safeStats.unknown} state pending`
                : 'All nodes reachable'
          }
        />
        <TrendWidget
          title="Fleet Reachability"
          value={safeStats.availability === null ? 'No data' : `${safeStats.availability.toFixed(2)}%`}
          icon={<Time />}
          color={slaColor}
          subInfo={`${safeStats.reachable}/${safeStats.monitored || 0} monitored reachable`}
        />
      </div>
 </>
 );
}
