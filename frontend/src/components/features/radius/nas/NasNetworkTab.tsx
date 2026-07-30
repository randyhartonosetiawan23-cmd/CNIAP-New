// [2026-07-30] Antigravity
// CHANGE  : Complete redesign & polish of NAS Interfaces & Historical Monthly Usage tab (NasNetworkTab.tsx).
// REASON  : User requested focus on the INTERFACES tab for high density, crisp NOC contrast, and enterprise polish.
// IMPACT  : NAS Detail Interfaces tab visual presentation, metric cards, and table controls.
// REF     : NAS-DETAIL-INTERFACES-REDESIGN-2026-07-30

"use client";

import React from 'react';
import { RecentlyViewed, Network_2, Download, BareMetalServer, Activity } from '@carbon/icons-react';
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
    <div className="space-y-6 pb-6">
      {/* Top Section: Active Interfaces Header & KPI Summary Strip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Network_2 size={14} className="text-emerald-400" />
            <h4 className="text-[12px] font-bold text-zinc-100 tracking-tight">Active Interfaces Telemetry</h4>
            <span className="text-[9px] font-mono text-zinc-500">({sortedInterfaces.length} active ports)</span>
          </div>
          <button
            type="button"
            onClick={handleDiscoverInterfaces}
            disabled={isDiscoveringInterfaces}
            className="px-3 py-1 text-[10px] font-bold text-zinc-950 bg-emerald-500 rounded hover:bg-emerald-400 disabled:opacity-50 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 select-none"
          >
            {isDiscoveringInterfaces ? 'Discovering via Rust...' : 'Discover via Rust Engine'}
          </button>
        </div>

        {interfaceDiscoveryMessage && (
          <div className="text-[10px] font-bold text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 rounded">
            {interfaceDiscoveryMessage}
          </div>
        )}

        {/* 5 KPI Metric Cards Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-2.5 shadow-md">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Total Ports</span>
            <span className="text-base font-bold tabular-nums font-mono text-zinc-100 mt-0.5 block">{interfaceSummary.totalPorts}</span>
          </div>

          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-2.5 shadow-md">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Fresh Samples</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-base font-bold tabular-nums font-mono text-emerald-400">{interfaceSummary.freshPorts}/{interfaceSummary.totalPorts}</span>
              {interfaceSummary.stalePorts + interfaceSummary.noSamplePorts > 0 && (
                <span className="text-[9px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded font-mono">
                  {interfaceSummary.stalePorts} stale
                </span>
              )}
            </div>
          </div>

          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-2.5 shadow-md">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">
              {interfaceSummary.throughputScope === 'wan' ? 'WAN Throughput' : 'Interface I/O Sum'}
            </span>
            <span
              className="text-base font-bold tabular-nums font-mono text-emerald-400 mt-0.5 block truncate"
              title={interfaceSummary.throughputScope === 'wan' ? 'Sum of tagged WAN interfaces' : 'Non-unique sum of interface telemetry'}
            >
              {formatThroughput(interfaceSummary.totalBps)}
            </span>
          </div>

          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-2.5 shadow-md">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Fault Counters</span>
            <span className={cn("text-base font-bold tabular-nums font-mono mt-0.5 block", interfaceSummary.totalFaults > 0 ? 'text-rose-400' : 'text-zinc-100')}>
              {interfaceSummary.totalFaults}
            </span>
          </div>

          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-2.5 shadow-md">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Last Sample</span>
            <span className="text-[11.5px] font-bold tabular-nums font-mono text-zinc-200 mt-1 block">
              {interfaceSummary.latestObservedAt ? formatTime(interfaceSummary.latestObservedAt) : 'No data'}
            </span>
          </div>
        </div>

        {/* Active Interfaces Table */}
        <div className="bg-[#0e1017] border border-zinc-800/80 overflow-hidden rounded-md shadow-lg">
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

      {/* Bottom Section: Historical Monthly Usage Ledger */}
      <div className="space-y-4 pt-4 border-t border-zinc-800/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-blue-400" />
              <h4 className="text-[12px] font-bold text-zinc-100 tracking-tight">Historical Monthly Usage Ledger</h4>
            </div>
            <span className="text-[9.5px] font-medium text-zinc-400">TimescaleDB SNMP counter-delta telemetry · Monthly aggregated ledger</span>
          </div>

          <div className="flex items-center gap-2">
            <Select value={effectiveSelectedLedgerYear} onValueChange={setSelectedLedgerYear}>
              <SelectTrigger className="h-8 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 rounded text-[10.5px] font-bold text-zinc-200 min-w-[70px] transition-colors px-2.5">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent className="bg-[#12141d] border border-zinc-700/80 min-w-[70px] rounded shadow-2xl">
                {availableYears.map(y => (
                  <SelectItem key={y} value={y} className="text-[10.5px] font-bold text-zinc-200">
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={resolvedSelectedLedgerIface} onValueChange={setSelectedLedgerIface}>
              <SelectTrigger className="h-8 bg-[#0e1017] border border-zinc-800 hover:border-zinc-700 rounded text-[10.5px] font-bold text-zinc-200 w-[220px] transition-colors px-2.5">
                <SelectValue placeholder="Interface" />
              </SelectTrigger>
              <SelectContent className="bg-[#12141d] border border-zinc-700/80 max-h-[260px] w-[var(--radix-select-trigger-width)] rounded shadow-2xl">
                {ledgerInterfaceOptions.map(iface => (
                  <SelectItem key={iface.name} value={iface.name} className="text-[10.5px] font-bold font-mono text-zinc-200">
                    {iface.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <button
              type="button"
              onClick={handleExportMonthly}
              disabled={isExporting || !selectedLedgerInterface}
              className="h-8 px-3 bg-emerald-500 text-zinc-950 font-bold rounded text-[10.5px] hover:bg-emerald-400 disabled:opacity-50 transition-colors flex items-center gap-1.5 shadow-sm select-none"
            >
              <Download size={13} />
              {isExporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {!selectedLedgerInterface ? (
            <div className="col-span-full py-10 flex flex-col items-center justify-center border border-dashed border-zinc-800 rounded-md bg-[#0a0b0e]">
              <RecentlyViewed size={22} className="text-zinc-600 mb-2" />
              <span className="text-[11px] font-semibold text-zinc-400">Select an interface to load canonical telemetry.</span>
            </div>
          ) : ledgerData.length === 0 ? (
            <div className="col-span-full py-10 flex flex-col items-center justify-center border border-dashed border-zinc-800 rounded-md bg-[#0a0b0e]">
              <RecentlyViewed size={22} className="text-zinc-600 mb-2" />
              <span className="text-[11px] font-semibold text-zinc-400">No telemetry data for {effectiveSelectedLedgerYear}</span>
            </div>
          ) : (
            ledgerData.map((row, idx) => (
              <div key={idx} className="px-3 py-2.5 bg-[#0e1017] border border-zinc-800/80 rounded-md group hover:border-zinc-700 transition-all shadow-sm">
                {/* Month header */}
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10.5px] font-bold text-zinc-100 tracking-tight">{row.month}</span>
                  <span className="text-[9px] font-bold font-mono text-zinc-300 bg-zinc-800/80 border border-zinc-700/50 px-1.5 py-0.5 rounded tabular-nums">
                    {formatBytes(row.total)}
                  </span>
                </div>
                {/* Rx / Tx inline */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] font-bold text-zinc-400 uppercase tracking-wider">↓ {ledgerDirectionLabels.received}</span>
                    <span className="text-[10px] font-bold font-mono text-emerald-400 tabular-nums">{formatBytes(row.rx)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] font-bold text-zinc-400 uppercase tracking-wider">↑ {ledgerDirectionLabels.transmitted}</span>
                    <span className="text-[10px] font-bold font-mono text-blue-400 tabular-nums">{formatBytes(row.tx)}</span>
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
