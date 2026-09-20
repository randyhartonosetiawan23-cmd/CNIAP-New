// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized observability card background (bg-zinc-900), hover state (hover:bg-zinc-800), and grid container gaps with NasObservabilityGrid.
// REASON : User request: complete visual parity across all RADIUS workspaces.
// IMPACT : RADIUS Users observability grid card styles and layouts.
// REF : NOC-OPERATIONAL-REDSIGN, FLAT-CARD-TELEMETRY-PARITY

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Reuse the shared KPI widget for Users and Guest observability grids.
// REASON  : The local copy rendered oversized 24px metrics and diverged from the verified NAS density contract.
// IMPACT  : Users and Guest KPI presentation only; metrics, trends, and data flow remain unchanged.
// REF     : RADIUS-KPI-CONSOLIDATION-2026-09-19

"use client";

import { TrendWidget } from '@/components/ui/TrendWidget';
import {
 UserAccess as Identity,
 ArrowUpRight,
 UserMultiple as Users,
 Warning as AlertCircle,
 Locked
} from '@/lib/icons/carbon';

interface UserObservabilityGridProps {
 stats: {
 total: number;
 online: number;
 locked: number;
 active: number;
 authSuccess: number;
 authFailure: number;
 availability: number;
 };
 telemetryTrend?: {
 auth?: number[];
 active?: number[];
 failures?: number[];
 };
 authChange?: string;
 activeChange?: string;
}

export function UserObservabilityGrid({ stats, telemetryTrend, authChange = "0.0", activeChange = "0.0" }: UserObservabilityGridProps) {
  return (
  <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">
  <TrendWidget
  title="Identity Vault"
  value={stats.total.toLocaleString()}
  icon={<Identity size={16} />}
  color="neutral"
  description={`${stats.active} Enabled / ${stats.total} Total`}
  />
  <TrendWidget
  title="Auth Success (24h)"
  value={stats.authSuccess.toLocaleString()}
  trend={Number.parseFloat(authChange)}
  negativeIsBad={false}
  icon={<ArrowUpRight size={16} />}
  color="success"
  data={telemetryTrend?.auth || [0, 0, 0, 0, 0]}
  />
  <TrendWidget
  title="Concurrent Sessions"
  value={stats.online.toLocaleString()}
  trend={Number.parseFloat(activeChange)}
  negativeIsBad={false}
  icon={<Users size={16} />}
  color="info"
  data={telemetryTrend?.active || [0, 0, 0, 0, 0]}
  />
  <TrendWidget
  title="Security Exceptions"
  value={stats.authFailure.toLocaleString()}
  icon={<AlertCircle size={16} />}
  color={stats.authFailure > 50 ? 'danger' : 'warning'}
  data={telemetryTrend?.failures || [0, 0, 0, 0, 0]}
  description="Failed Attempts (24h)"
  />
  <TrendWidget
  title="Locked Accounts"
  value={stats.locked.toString()}
  icon={<Locked size={16} />}
  color={stats.locked > 0 ? 'danger' : 'neutral'}
  description="Suspended Identities"
  />
 </div>
 );
}
