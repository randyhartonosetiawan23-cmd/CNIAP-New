// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Re-architected container to bg-[#0c0c0e] with gap-2, upgraded TrendWidget to use individual border border-zinc-800/40, Level 2 rounded corners, and Carbon Icons
// REASON : User request: complete visual parity and components consistency with NAS and User Observability grids
// IMPACT : RADIUS Profiles telemetry summary cards layout and style
// REF : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reuse the shared KPI widget for profile observability cards.
// REASON  : The local copy rendered oversized 24px metrics and diverged from the verified NAS density contract.
// IMPACT  : Profile KPI presentation only; metrics, trends, and data flow remain unchanged.
// REF     : RADIUS-KPI-CONSOLIDATION-2026-09-19

"use client";

import { TrendWidget } from '@/components/ui/TrendWidget';
import {
 Workspace as Layers,
 Activity,
 Flash as Zap,
 UserAccess as ShieldCheck,
 UserMultiple as IconUsersGroup
} from '@/lib/icons/carbon';

interface ProfileObservabilityGridProps {
 stats: {
 total: number;
 active: number;
 disabled: number;
 withQos: number;
 qosCoverage: number;
 concurrencyTotal: number;
 };
 telemetryTrend?: {
 assignments?: number[];
 };
}

export function ProfileObservabilityGrid({ stats, telemetryTrend }: ProfileObservabilityGridProps) {
  return (
  <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">
  <TrendWidget
  title="Profile Directory"
  value={stats.total.toLocaleString()}
  icon={<Layers size={16} />}
  color="neutral"
  description="Defined RADIUS Groups"
  />
  <TrendWidget
  title="Active Policies"
  value={stats.active.toLocaleString()}
  icon={<Activity size={16} />}
  color="success"
  description="In-Service Groups"
  data={telemetryTrend?.assignments || [0, 0, 0, 0, 0]}
  />
  <TrendWidget
  title="QoS Integration"
  value={`${stats.qosCoverage}%`}
  icon={<Zap size={16} />}
  color="warning"
  description="Bandwidth Linked"
  />
  <TrendWidget
  title="Concurrency Limit"
  value={stats.concurrencyTotal.toLocaleString()}
  icon={<IconUsersGroup size={16} />}
  color="info"
  description="Total Allowed Flows"
  />
  <TrendWidget
  title="Security Vault"
  value={stats.total.toString()}
  icon={<ShieldCheck size={16} />}
  color="neutral"
  description="Protected Profiles"
 />
 </div>
 );
}
