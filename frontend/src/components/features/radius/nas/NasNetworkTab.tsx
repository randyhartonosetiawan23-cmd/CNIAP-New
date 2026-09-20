// [2026-07-30] Antigravity
// CHANGE  : Updated NasNetworkTab.tsx with standard Network Engineering terminology, clean NOC metrics, and Ignore tag support.
// REASON  : User requested exact network engineering vocabulary (UP, DOWN, ADMIN DOWN, IGNORED, Link Speed, Aggregate Bandwidth, Poller Sync Time) avoiding AI slop.
// IMPACT  : NAS Detail Interfaces tab terminology, KPI cards, and interface data table.
// REF     : NAS-NETWORK-ENG-TERMINOLOGY-2026-07-30

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate SNMP interface discovery by radius:write.
// REASON      : Discovery creates persisted interface monitors and must not be offered to read-only operators.
// RISK        : Client state can be stale; backend authorization remains the enforcement boundary.
// MITIGATION  : Preserve read-only interface telemetry and verify denied control visibility in component tests.
// TESTING     : NAS Detail mutation-control regression tests.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

"use client";

import React from 'react';
import { Network_2, Download, Activity } from '@/lib/icons/carbon';
import { cn } from '@/lib/utils';
import { formatTime } from '@/lib/formatters';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { useAuth } from '@/context/AuthContext';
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
  // [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]
  // CHANGE  : Optional ledger query state surfaces for loading, error retry, and empty explanation.
  // REASON  : Failed monthly queries previously rendered a silent blank audit section.
  // IMPACT  : Interface Monthly Traffic Ledger reliability.
  // REF     : NAS-FRONTEND-STABILITY-AUDIT-2026-08-22
  ledgerIsLoading?: boolean;
  ledgerIsError?: boolean;
  onRetryLedger?: () => void;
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
  ledgerIsLoading = false,
  ledgerIsError = false,
  onRetryLedger,
}: NasNetworkTabProps) {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('radius:write');

  return (
    <div className="space-y-6 pb-6">
      {/* Top Section: Active Interfaces Header & KPI Summary Strip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
          <div className="flex items-center gap-2">
            <Network_2 size={14} className="text-emerald-400" />
            <h4 className="text-[12px] font-bold text-zinc-100 tracking-tight">Network Interface Telemetry</h4>
            <span className="text-[9px] font-mono text-zinc-400">({sortedInterfaces.length} monitored interfaces)</span>
          </div>
          {canWrite && <button
            type="button"
            onClick={handleDiscoverInterfaces}
            disabled={isDiscoveringInterfaces}
            className="px-3 py-1 text-[10px] font-bold text-zinc-950 bg-emerald-500 rounded hover:bg-emerald-400 disabled:opacity-50 transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 select-none"
          >
            {isDiscoveringInterfaces ? 'Discovering via SNMP...' : 'Discover Interfaces (SNMP)'}
          </button>
          }
        </div>

        {interfaceDiscoveryMessage && (
          <div className="text-[10px] font-bold text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 rounded">
            {interfaceDiscoveryMessage}
          </div>
        )}

        {/* 5 KPI Metric Cards Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="border border-border bg-surface-1 px-3.5 py-2.5">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Monitored Interfaces</span>
            <span className="text-base font-bold tabular-nums font-mono text-zinc-100 mt-0.5 block">{interfaceSummary.totalPorts}</span>
          </div>

          <div className="border border-border bg-surface-1 px-3.5 py-2.5">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Active Polled Ports</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-base font-bold tabular-nums font-mono text-emerald-400">{interfaceSummary.freshPorts}/{interfaceSummary.totalPorts}</span>
              {interfaceSummary.stalePorts + interfaceSummary.noSamplePorts > 0 && (
                <span className="text-[9px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded font-mono">
                  {interfaceSummary.stalePorts} stale
                </span>
              )}
            </div>
          </div>

          <div className="border border-border bg-surface-1 px-3.5 py-2.5">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">
              {interfaceSummary.throughputScope === 'wan' ? 'WAN Throughput (I/O)' : 'Aggregate Bandwidth (I/O)'}
            </span>
            <span
              className="text-base font-bold tabular-nums font-mono text-emerald-400 mt-0.5 block truncate"
              title={interfaceSummary.throughputScope === 'wan' ? 'Sum of tagged WAN interfaces' : 'Sum of monitored interface telemetry'}
            >
              {formatThroughput(interfaceSummary.totalBps)}
            </span>
          </div>

          <div className="border border-border bg-surface-1 px-3.5 py-2.5">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Interface Errors &amp; Discards</span>
            <span className={cn("text-base font-bold tabular-nums font-mono mt-0.5 block", interfaceSummary.totalFaults > 0 ? 'text-amber-400' : 'text-zinc-100')}>
              {interfaceSummary.totalFaults}
            </span>
          </div>

          <div className="border border-border bg-surface-1 px-3.5 py-2.5">
            <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">Poller Sync Time</span>
            <span className="text-[11.5px] font-bold tabular-nums font-mono text-zinc-200 mt-1 block">
              {interfaceSummary.latestObservedAt ? formatTime(interfaceSummary.latestObservedAt) : 'No data'}
            </span>
          </div>
        </div>

        {/* Active Interfaces Table */}
        <div className="overflow-hidden border border-border bg-surface-1">
          <DataTable
            data={sortedInterfaces}
            columns={interfaceColumns}
            density="compact"
            borderless
            hidePagination
            minRows={6}
            emptyTitle="No interface telemetry"
            emptyDescription="Run Discover Interfaces (SNMP) or wait for the next SNMP poller cycle."
          />
        </div>
      </div>

      {/* Bottom Section: Historical Monthly Usage Ledger */}
      <div className="space-y-4 pt-4 border-t border-zinc-800/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-blue-400" />
              <h4 className="text-[12px] font-bold text-zinc-100 tracking-tight">Interface Monthly Traffic Ledger</h4>
            </div>
            <span className="text-[9.5px] font-medium text-zinc-400">SNMP counter-delta telemetry · Monthly aggregated volume</span>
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
              className="h-8 px-3 text-[10.5px] font-bold text-zinc-200 bg-[#14161d] border border-zinc-700/80 hover:bg-zinc-800 hover:border-zinc-600 rounded disabled:opacity-50 transition-colors flex items-center gap-1.5 shrink-0"
            >
              <Download size={13} />
              <span>{isExporting ? 'Exporting...' : 'Export Audit CSV'}</span>
            </button>
          </div>
        </div>

        {/* [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id] Ledger state surfaces. REF: NAS-FRONTEND-STABILITY-AUDIT-2026-08-22 */}
        {ledgerIsLoading && (
          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-6 text-center">
            <span className="text-[11px] font-semibold text-zinc-400">Loading monthly samples…</span>
          </div>
        )}
        {!ledgerIsLoading && ledgerIsError && (
          <div className="flex flex-col items-center justify-between gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-6 text-center sm:flex-row">
            <span className="text-[11px] font-semibold text-rose-300">Monthly ledger could not be loaded.</span>
            <button
              type="button"
              onClick={onRetryLedger}
              className="h-7 rounded border border-rose-500/40 bg-rose-500/10 px-3 text-[10px] font-bold text-rose-200 transition-colors hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
            >
              Retry
            </button>
          </div>
        )}
        {!ledgerIsLoading && !ledgerIsError && ledgerData.length === 0 && (
          <div className="rounded-md border border-zinc-800/80 bg-[#0e1017] px-3.5 py-6 text-center">
            <span className="text-[11px] font-medium text-zinc-500">No monthly samples recorded for this interface yet.</span>
          </div>
        )}
        {ledgerData.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {ledgerData.map(row => (
            <div key={row.month} className="space-y-2 border border-border bg-surface-1 p-3">
              <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5">
                <span className="text-[11px] font-bold text-zinc-100 font-mono">{row.month}</span>
                <span className="text-[9px] font-bold font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                  {formatBytes(row.total)}
                </span>
              </div>
              <div className="space-y-1 font-mono text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">{ledgerDirectionLabels.received} (Rx)</span>
                  <span className="font-bold text-emerald-400">{formatBytes(row.rx)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">{ledgerDirectionLabels.transmitted} (Tx)</span>
                  <span className="font-bold text-blue-400">{formatBytes(row.tx)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize interface KPI, ledger, and empty-state surfaces to the NAS detail baseline.
// REASON  : Local hardcoded cards and shadows made the Interfaces tab visually heavier than adjacent tabs.
// IMPACT  : NAS detail Interfaces tab presentation only.
// REF     : NAS-UI-POLISH-2026-09-20
