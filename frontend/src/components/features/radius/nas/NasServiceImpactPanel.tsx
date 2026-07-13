// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Restyled NAS service impact records to match the NAS detail baseline.
// REASON  : The service impact list used Phase 1 rounded/tinted card styling that looked detached from the surrounding modal.
// IMPACT  : NAS detail service-impact readability and visual consistency.
// REF     : NAS-UI-BASELINE-2026-07-12

/**
 * NAS Service Impact Panel — Phase 1
 * 
 * Displays which business services are impacted by outages on a NAS device.
 * Shows impact level, duration, and service details for each affected service.
 * 
 * [2026-07-03] OpenCode
 * CHANGE : Initial Phase 1 NAS Service Impact panel component.
 * REASON : Enable service impact tracking per NAS outage.
 * REF : Phase 1 — NAS Outage Audit & SLA
 */

import React from 'react';
import { useNasServiceImpact } from '@/hooks/useNasOutageData';
import { cn } from '@/lib/utils';

// ─── Helpers ───────────────────────────────────────────────────────────────

import { formatDuration } from './nas-inventory.utils';

function formatTimestamp(ts: string | null | undefined): string {
 if (!ts) return '—';
 try {
 const d = new Date(ts);
 return d.toLocaleString();
 } catch {
 return ts;
 }
}

function impactColor(level: string): string {
 switch (level) {
 case 'critical': return 'text-rose-400 bg-zinc-950 border-rose-500/25';
 case 'high': return 'text-orange-400 bg-zinc-950 border-orange-500/25';
 case 'medium': return 'text-amber-400 bg-zinc-950 border-amber-500/25';
 case 'low': return 'text-yellow-400 bg-zinc-950 border-yellow-500/25';
 case 'none': return 'text-zinc-500 bg-zinc-950 border-zinc-700/50';
 default: return 'text-zinc-400 bg-zinc-950 border-zinc-800';
 }
}

// ─── Props ─────────────────────────────────────────────────────────────────

interface NasServiceImpactPanelProps {
 nasId: number;
}

// ─── Main Component ────────────────────────────────────────────────────────

export function NasServiceImpactPanel({ nasId }: NasServiceImpactPanelProps) {
 const { data, isLoading, error } = useNasServiceImpact(nasId);

 if (isLoading) {
 return (
 <div className="text-[11px] text-zinc-500 p-4 text-center">
 Loading service impact data...
 </div>
 );
 }

 if (error) {
 return (
 <div className="text-[11px] text-rose-400 p-4 text-center">
 Failed to load service impact data.
 </div>
 );
 }

 const impacts = data ?? [];

 if (impacts.length === 0) {
 return (
 <div className="text-[11px] text-zinc-500 p-6 text-center border border-dashed border-zinc-700/50 rounded">
 No service impact records for this device. Service impacts are created automatically when
 an outage is detected and service dependencies are configured.
 </div>
 );
 }

 return (
 <div className="space-y-3">
 {/* Header */}
 <div className="flex items-center justify-between">
 <h3 className="text-[11px] font-semibold text-zinc-200">
 Service Impact
 <span className="text-zinc-500 ml-1">({impacts.length})</span>
 </h3>
 </div>

 {/* Impact List */}
 <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
 {impacts.map((impact) => (
 <div
 key={impact.id}
 className={cn(
 'border rounded p-3',
 impactColor(impact.impact_level),
 )}
 >
 <div className="flex items-center justify-between mb-1">
 <span className="text-[11px] font-semibold text-zinc-200">
 {impact.service_name || `Service #${impact.service_id}`}
 </span>
 <span className="text-[10px] font-mono">
 {impact.impact_level}
 </span>
 </div>
 <div className="grid grid-cols-2 gap-1 text-[10px] text-zinc-400">
 <div>
 Started: <span className="text-zinc-300">
 {formatTimestamp(impact.started_at)}
 </span>
 </div>
 <div>
 Duration: <span className="text-zinc-300">
 {formatDuration(impact.duration_seconds)}
 </span>
 </div>
 {impact.ended_at && (
 <div className="col-span-2">
 Ended: <span className="text-zinc-300">
 {formatTimestamp(impact.ended_at)}
 </span>
 </div>
 )}
 </div>
 </div>
 ))}
 </div>
 </div>
 );
}
