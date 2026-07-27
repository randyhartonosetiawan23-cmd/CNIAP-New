// [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Extracted the NAS Interfaces tab into a focused presentation component.
// REASON  : Keep the detail modal shell focused on orchestration while preserving the complete interface and monthly audit workflow.
// IMPACT  : NAS detail Interfaces tab presentation only; query ownership and mutations remain in NasDetailModal.
// REF     : NAS-DETAIL-INTERFACE-EXTRACTION-2026-07-27

import React from 'react';
import { RecentlyViewed } from '@carbon/icons-react';
import { cn } from '@/lib/utils';
import { formatTime } from '@/lib/formatters';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import type { NasPortSampleState } from '@/types';

type NasInterfaceRow = {
  id: string;
  name: string;
  index: number;
  status: string;
  admin_status?: string | null;
  speed_bps: number;
  traffic_in_bps: number;
  traffic_out_bps: number;
  description?: string;
  enabled?: boolean;
  vlan_id?: number | null;
  errors_in?: number | null;
  errors_out?: number | null;
  discards_in?: number | null;
  discards_out?: number | null;
  bandwidth_utilization_pct?: number | null;
  sample_state: NasPortSampleState;
  sample_reason?: string | null;
  observed_at?: string | null;
};

type NasInterfaceSummary = {
  totalPorts: number;
  freshPorts: number;
  stalePorts: number;
  noSamplePorts: number;
  totalBps: number;
  throughputScope: string;
  totalFaults: number;
  latestObservedAt: string | null;
};

type NasLedgerRow = {
  month: string;
  rx: number;
  tx: number;
  total: number;
};

interface NasNetworkTabProps {
  interfaceSummary: NasInterfaceSummary;
  isDiscoveringInterfaces: boolean;
  handleDiscoverInterfaces: () => void | Promise<void>;
  interfaceDiscoveryMessage: string | null;
  sortedInterfaces: NasInterfaceRow[];
  interfaceColumns: Column<NasInterfaceRow>[];
  formatThroughput: (value: number) => string;
  effectiveSelectedLedgerYear: string;
  setSelectedLedgerYear: React.Dispatch<React.SetStateAction<string>>;
  availableYears: string[];
  resolvedSelectedLedgerIface: string;
  setSelectedLedgerIface: React.Dispatch<React.SetStateAction<string>>;
  ledgerInterfaceOptions: NasInterfaceRow[];
  handleExportMonthly: () => void;
  isExporting: boolean;
  selectedLedgerInterface: NasInterfaceRow | null;
  ledgerData: NasLedgerRow[];
  ledgerDirectionLabels: { received: string; transmitted: string };
  formatBytes: (value: number) => string;
}

export function NasNetworkTab({
  interfaceSummary,
  isDiscoveringInterfaces,
  handleDiscoverInterfaces,
  interfaceDiscoveryMessage,
  sortedInterfaces,
  interfaceColumns,
  formatThroughput,
  effectiveSelectedLedgerYear,
  setSelectedLedgerYear,
  availableYears,
  resolvedSelectedLedgerIface,
  setSelectedLedgerIface,
  ledgerInterfaceOptions,
  handleExportMonthly,
  isExporting,
  selectedLedgerInterface,
  ledgerData,
  ledgerDirectionLabels,
  formatBytes,
}: NasNetworkTabProps) {
  return (

 <div className="space-y-8 pb-6">
 <div className="space-y-4">
 <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
 <div className="flex items-center gap-2">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Active Interfaces</h4>
 </div>
 <button
 type="button"
 onClick={handleDiscoverInterfaces}
 disabled={isDiscoveringInterfaces}
 className="px-2 py-1 text-[9px] font-semibold text-sky-400 border border-sky-500/25 bg-sky-500/10 rounded hover:bg-sky-500/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
 >
 {isDiscoveringInterfaces ? 'Discovering...' : 'Discover via Rust'}
 </button>
 </div>
 {interfaceDiscoveryMessage && (
 <div className="text-[9px] font-bold text-zinc-400 border border-zinc-900 bg-black/30 px-2 py-1.5 rounded">
 {interfaceDiscoveryMessage}
 </div>
 )}
 <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Ports</span>
 <span className="text-sm font-semibold tabular-nums text-zinc-200">{interfaceSummary.totalPorts}</span>
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Fresh samples</span>
 <span className="text-sm font-semibold tabular-nums text-emerald-400">{interfaceSummary.freshPorts}/{interfaceSummary.totalPorts}</span>
 {interfaceSummary.stalePorts + interfaceSummary.noSamplePorts > 0 && (
 <span className="ml-1 text-[9px] font-bold text-amber-500">{interfaceSummary.stalePorts} stale / {interfaceSummary.noSamplePorts} empty</span>
 )}
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">
 {interfaceSummary.throughputScope === 'wan' ? 'WAN Throughput' : 'Interface I/O Sum'}
 </span>
 <span
 className="text-sm font-semibold tabular-nums text-zinc-200"
 title={interfaceSummary.throughputScope === 'wan' ? 'Sum of tagged WAN interfaces' : 'Non-unique sum; routed traffic may appear on multiple interfaces'}
 >
 {formatThroughput(interfaceSummary.totalBps)}
 </span>
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Fault counters</span>
 <span className={cn("text-sm font-semibold tabular-nums", interfaceSummary.totalFaults > 0 ? 'text-rose-400' : 'text-zinc-200')}>{interfaceSummary.totalFaults}</span>
 </div>
 <div className="rounded border border-zinc-900 bg-black/30 px-3 py-2">
 <span className="block text-[8px] font-semibold tracking-widest text-zinc-600">Last sample</span>
 <span className="text-[11px] font-semibold tabular-nums text-zinc-300">{interfaceSummary.latestObservedAt ? formatTime(interfaceSummary.latestObservedAt) : 'No data'}</span>
 </div>
 </div>
 <div className="bg-[#0c0c0e] border border-zinc-900 overflow-hidden rounded">
 <DataTable
 data={sortedInterfaces}
 columns={interfaceColumns}
 density="compact"
 borderless
 hidePagination
 minRows={6}
 emptyTitle="No interface telemetry"
 emptyDescription="Run Discover via Rust or wait for the next SNMP telemetry sample."
 />
 </div>
 </div>

 <div className="space-y-4 pt-6 border-t border-zinc-900">
 <div className="flex items-center justify-between">
 <div className="flex flex-col gap-0.5">
 <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">Historical Monthly Usage</h4>
 <span className="text-[9px] font-bold text-zinc-600 tracking-tight">TimescaleDB SNMP counter-delta telemetry · available data only</span>
 </div>
 <div className="flex items-center gap-2">
 <Select value={effectiveSelectedLedgerYear} onValueChange={setSelectedLedgerYear}>
 <SelectTrigger className="h-7 bg-zinc-900/50 border-zinc-800 rounded text-[10px] font-bold text-zinc-400 min-w-[60px] w-[60px] hover:bg-zinc-800 transition-colors px-2 [&>svg]:hidden">
 <SelectValue placeholder="Year" />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border-zinc-800 min-w-[60px] w-[60px] rounded shadow-2xl">
 {availableYears.map(y => (
 <SelectItem key={y} value={y} className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden">
 {y}
 </SelectItem>
 ))}
 </SelectContent>
 </Select>

 <Select value={resolvedSelectedLedgerIface} onValueChange={setSelectedLedgerIface}>
 <SelectTrigger className="h-7 bg-zinc-900/50 border-zinc-800 rounded text-[10px] font-bold text-zinc-400 min-w-[120px] max-w-[180px] hover:bg-zinc-800 transition-colors px-2 [&>svg]:hidden">
 <SelectValue placeholder="Interface" />
 </SelectTrigger>
 <SelectContent className="bg-zinc-950 border-zinc-800 max-h-[200px] min-w-[120px] w-[var(--radix-select-trigger-width)] rounded shadow-2xl">
 {ledgerInterfaceOptions.map(iface => (
 <SelectItem key={iface.name} value={iface.name} className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden">
 {iface.name}
 </SelectItem>
 ))}
 </SelectContent>
 </Select>
 </div>
 </div>
 <div className="flex items-center gap-2 shrink-0">
 <button
   type="button"
   onClick={handleExportMonthly}
   disabled={isExporting || !selectedLedgerInterface}
   className="h-7 px-2.5 bg-zinc-900/50 border border-zinc-800 rounded text-[10px] font-bold text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-50 transition-colors flex items-center gap-1.5"
 >
   <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
   {isExporting ? 'Exporting...' : 'Export CSV'}
 </button>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
 {!selectedLedgerInterface ? (
 <div className="col-span-full py-12 flex flex-col items-center justify-center border border-dashed border-zinc-900 rounded bg-black/20">
 <RecentlyViewed size={24} className="text-zinc-800/50 mb-2" />
 <span className="text-[10px] font-bold text-zinc-600">Select an interface to load canonical telemetry.</span>
 </div>
 ) : ledgerData.length === 0 ? (
 <div className="col-span-full py-12 flex flex-col items-center justify-center border border-dashed border-zinc-900 rounded bg-black/20">
 <RecentlyViewed size={24} className="text-zinc-800/50 mb-2" />
 <span className="text-[10px] font-bold text-zinc-600">No telemetry data for {effectiveSelectedLedgerYear}</span>
 </div>
 ) : (
 ledgerData.map((row, idx) => (
 <div key={idx} className="p-3 bg-black/40 border border-zinc-900 rounded space-y-3 group hover:border-zinc-700/50 transition-all shadow-sm">
 <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
 <span className="text-[11px] font-bold text-zinc-300">{row.month}</span>
 <span className="text-[10px] font-bold text-zinc-500 tabular-nums">{formatBytes(row.total)}</span>
 </div>
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-0.5">
 <span className="text-[8px] font-bold text-zinc-600 tracking-tight">{ledgerDirectionLabels.received}</span>
 <div className="text-[10px] font-bold text-emerald-500 tabular-nums">{formatBytes(row.rx)}</div>
 </div>
 <div className="space-y-0.5 text-right">
 <span className="text-[8px] font-bold text-zinc-600 tracking-tight">{ledgerDirectionLabels.transmitted}</span>
 <div className="text-[10px] font-bold text-blue-500 tabular-nums">{formatBytes(row.tx)}</div>
 </div>
 </div>
 </div>
 ))
 )}
 </div>
 </div>
 </div>

  );
}
