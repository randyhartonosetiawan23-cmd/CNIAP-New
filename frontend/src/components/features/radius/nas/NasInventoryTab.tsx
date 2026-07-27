import React from 'react';
import { cn, formatMacAddress } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip';
import { Information } from '@carbon/icons-react';
import type { Nas } from '@/types';

// ═══════════════════════════════════════════════════════════════════════════════
// NasInventoryTab.tsx — Extracted from NasDetailModal
// DATE      : 2026-07-27
// CHANGE    : Extract inventory tab (Hardware Identity, Location, Compliance, Notes)
// REASON    : NasDetailModal was 1278 lines; extracting tabs improves maintainability.
// IMPACT    : NasDetailModal ~60 lines smaller; NasInventoryTab self-contained.
// ═══════════════════════════════════════════════════════════════════════════════

interface NasInventoryTabProps {
  // Use Nas & Record to match parent behavior — some fields (serial_number) exist at runtime
  // but aren't in the Nas type definition. Parent already accesses them freely.
  liveNas: Nas & { serial_number?: string | null };
}

function TechnicalRow({
  label,
  value,
  status,
  tooltip,
}: {
  label: string;
  value: string;
  status?: 'success' | 'warning' | 'danger';
  tooltip?: string;
}) {
  return (
    <div className="group/row flex min-h-[48px] items-start justify-between rounded border-b border-zinc-900/50 py-3 last:border-0">
      <div className="flex items-center gap-1.5 mt-[2px]">
        <span className="text-[11px] font-bold tracking-tight text-zinc-500 transition-colors group-hover/row:text-zinc-400">
          {label}
        </span>
        {tooltip && (
          <TooltipProvider delayDuration={100}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" className="text-zinc-600 hover:text-primary cursor-help">
                  <Information className="w-2.5 h-2.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                className="bg-zinc-900 border-zinc-800 text-[9px] font-bold tracking-tight text-zinc-100 max-w-[200px]"
              >
                {tooltip}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <span
        className={cn(
          'text-[11px] font-bold tabular-nums text-right max-w-[65%] leading-relaxed',
          status === 'success'
            ? 'text-emerald-500'
            : status === 'warning'
              ? 'text-amber-500'
              : status === 'danger'
                ? 'text-rose-500'
                : 'text-zinc-200',
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function NasInventoryTab({ liveNas }: NasInventoryTabProps) {
  return (
    <div className="space-y-6 pb-6">
      {/* Hardware Identity */}
      <div className="space-y-1">
        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">
          Hardware Identity
        </h4>
        <div className="grid grid-cols-2 gap-x-12 border-t border-zinc-900 pt-1">
          <TechnicalRow label="Hardware Model" value={liveNas.model || 'Not Discovered'} />
          <TechnicalRow
            label="Firmware Version"
            value={liveNas.firmware_version || 'Not Discovered'}
          />
          <TechnicalRow
            label="Hardware Serial"
            value={liveNas.serial_number || 'Not Discovered'}
          />
          <TechnicalRow
            label="Interface MAC"
            value={
              liveNas.mac_address ? formatMacAddress(liveNas.mac_address) : 'Not Discovered'
            }
          />
          <TechnicalRow
            label="Storage Capacity"
            value={
              liveNas.storage_size_bytes
                ? `${(liveNas.storage_size_bytes / 1024 ** 3).toFixed(1)} GB`
                : 'Not Discovered'
            }
          />
          <TechnicalRow label="Vendor" value={liveNas.vendor || 'Not Discovered'} />
        </div>
      </div>

      {/* Physical Location */}
      <div className="space-y-1 pt-4 border-t border-zinc-900">
        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">
          Physical Location
        </h4>
        <div className="grid grid-cols-2 gap-x-12 pt-1">
          <TechnicalRow
            label="Site"
            value={liveNas.site_name || 'Unassigned'}
            status={liveNas.site_name ? undefined : 'warning'}
          />
          <TechnicalRow
            label="Rack"
            value={
              liveNas.rack_name
                ? `${liveNas.rack_name}${liveNas.rack_position ? ` — U${liveNas.rack_position}` : ''} (${liveNas.rack_face || 'front'})`
                : 'Not Racked'
            }
          />
        </div>
      </div>

      {/* Security Compliance */}
      <div className="space-y-1 pt-4 border-t border-zinc-900">
        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">
          Security Compliance
        </h4>
        <div className="grid grid-cols-2 gap-x-12 pt-1">
          <TechnicalRow
            label="RADIUS Secret"
            value={liveNas.has_secret ? 'Configured' : '⚠ Not Set'}
            status={liveNas.has_secret ? 'success' : 'danger'}
            tooltip="Shared RADIUS secret must be set for NAS to authenticate users"
          />
          <TechnicalRow
            label="Monitoring"
            value={liveNas.is_monitored ? 'Rust Telemetry Enabled' : 'Not Monitored'}
            status={liveNas.is_monitored ? 'success' : 'warning'}
          />
          <TechnicalRow
            label="Segment Tags"
            value={liveNas.tags?.length > 0 ? liveNas.tags.join(', ') : 'Untagged'}
          />
        </div>
      </div>

      {/* Operational Role */}
      {liveNas.description && (
        <div className="space-y-3 pt-4 border-t border-zinc-900">
          <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">
            Operational Role
          </h4>
          <div className="bg-black/40 border border-zinc-900 p-4 rounded">
            <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">
              {liveNas.description}
            </p>
          </div>
        </div>
      )}

      {/* Administrative Notes */}
      <div className="space-y-3 pt-4 border-t border-zinc-900">
        <h4 className="text-[11.5px] font-bold text-zinc-400 tracking-tight">
          Administrative Notes
        </h4>
        <div className="bg-black/40 border border-zinc-900 p-6 rounded">
          <p className="text-[11px] text-zinc-500 leading-relaxed italic font-medium">
            {liveNas.comment || 'No operational notes documented.'}
          </p>
        </div>
      </div>
    </div>
  );
}
