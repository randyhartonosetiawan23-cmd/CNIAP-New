// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Re-architected container to bg-[#0c0c0e] with gap-2, upgraded TrendWidget to use individual border border-zinc-800/40, Level 2 rounded corners, and Carbon Icons
// REASON : User request: complete visual parity and components consistency with NAS and User Observability grids
// IMPACT : RADIUS QoS telemetry summary cards layout and style
// REF : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reuse the shared KPI widget for QoS observability cards.
// REASON  : The local copy rendered oversized 24px metrics and diverged from the verified NAS density contract.
// IMPACT  : QoS KPI presentation only; metrics, trends, and data flow remain unchanged.
// REF     : RADIUS-KPI-CONSOLIDATION-2026-09-19

"use client";

import { TrendWidget } from '@/components/ui/TrendWidget';
import {
 Flash as Bolt,
 Activity,
 Analytics as ChartBar,
 Warning as AlertCircle
} from '@/lib/icons/carbon';

interface BandwidthObservabilityGridProps {
 stats: {
 total: number;
 avgLimit: string;
 burstEnabled: number;
 highPriority: number;
 };
 telemetryTrend?: {
 usage?: number[];
 };
}

export function BandwidthObservabilityGrid({ stats, telemetryTrend }: BandwidthObservabilityGridProps) {
  return (
  <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-4 md:p-4">
  <TrendWidget
  title="QoS Templates"
  value={stats.total.toLocaleString()}
  icon={<Bolt size={16} />}
  color="info"
  description="Defined Strategies"
  />
  <TrendWidget
  title="Avg Bandwidth"
  value={stats.avgLimit}
  icon={<Activity size={16} />}
  color="success"
  description="Cluster Mean"
  data={telemetryTrend?.usage || [0, 0, 0, 0, 0]}
  />
  <TrendWidget
  title="Burst Optimized"
  value={stats.burstEnabled.toString()}
  icon={<ChartBar size={16} />}
  color="warning"
  description="Templates With Burst"
  />
  <TrendWidget
  title="Industrial Priority"
  value={stats.highPriority.toString()}
  icon={<AlertCircle size={16} />}
  color="danger"
  description="P1 Critical Paths"
 />
 </div>
 );
}
