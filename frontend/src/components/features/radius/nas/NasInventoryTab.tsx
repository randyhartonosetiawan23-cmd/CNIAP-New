// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Flatten Inventory tab cards onto the shared NAS surface and spacing scale.
// REASON  : Repeated hardcoded dark cards and shadows fragmented the detail-workspace hierarchy.
// IMPACT  : NAS detail Inventory tab presentation only.
// REF     : NAS-UI-POLISH-2026-09-20

// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasInventoryTab.tsx with high-contrast NOC cards, font-mono values, and segment tag badges.
// REASON  : User requested complete UI/UX polish and enterprise best-practice design across all tabs.
// IMPACT  : NAS Detail Inventory tab visual density, readability, and contrast.
// REF     : NAS-DETAIL-INVENTORY-POLISH-2026-07-30

import React from 'react';
import { cn, formatMacAddress } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip';
import { Information, Chip, Location, Security, Notebook } from '@/lib/icons/carbon';
import type { Nas } from '@/types';

interface NasInventoryTabProps {
  liveNas: Nas & { serial_number?: string | null };
}

function TechnicalRow({
  label,
  value,
  status,
  tooltip,
}: {
  label: string;
  value: React.ReactNode;
  status?: 'success' | 'warning' | 'danger';
  tooltip?: string;
}) {
  return (
    <div className="group/row flex min-h-[42px] items-center justify-between gap-3 border-b border-border/60 py-2 last:border-0">
      <div className="flex min-w-0 items-center gap-1.5">
         <span className="text-[11px] font-medium text-muted-foreground transition-colors group-hover/row:text-foreground-secondary">
          {label}
        </span>
        {tooltip && (
          <TooltipProvider delayDuration={100}>
            <Tooltip>
              <TooltipTrigger asChild>
                 <button
                   type="button"
                   aria-label={`More information about ${label}`}
                   className="inline-flex h-6 w-6 shrink-0 cursor-help items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                 >
                  <Information className="w-3 h-3" />
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                 className="z-50 max-w-[220px] border border-border-strong bg-surface-1 p-2.5 text-[10px] font-bold tracking-tight text-foreground shadow-panel-soft"
              >
                {tooltip}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <span
        className={cn(
          'min-w-0 max-w-[65%] text-right text-[11px] font-semibold font-mono tabular-nums leading-relaxed [overflow-wrap:anywhere]',
          status === 'success'
            ? 'text-emerald-400'
            : status === 'warning'
              ? 'text-amber-400'
              : status === 'danger'
                ? 'text-rose-400'
                : 'text-foreground-secondary',
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function NasInventoryTab({ liveNas }: NasInventoryTabProps) {
  return (
    <div className="space-y-4 pb-6">
      {/* Hardware & Location Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Hardware Identity Card */}
        <section className="space-y-3 border border-border bg-surface-1 p-4">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <Chip size={15} className="text-emerald-400" />
             <h4 className="text-[12px] font-bold tracking-tight text-foreground">Hardware &amp; Firmware Identity</h4>
          </div>
          <div className="space-y-0.5">
            <TechnicalRow label="Hardware Model" value={liveNas.model || 'Not Discovered'} />
            <TechnicalRow label="Firmware Version" value={liveNas.firmware_version || 'Not Discovered'} />
            <TechnicalRow label="Hardware Serial" value={liveNas.serial_number || 'Not Discovered'} />
            <TechnicalRow label="Interface MAC" value={liveNas.mac_address ? formatMacAddress(liveNas.mac_address) : 'Not Discovered'} />
            <TechnicalRow
              label="Storage Capacity"
              value={liveNas.storage_size_bytes ? `${(liveNas.storage_size_bytes / 1024 ** 3).toFixed(1)} GB` : 'Not Discovered'}
            />
            <TechnicalRow label="Vendor" value={liveNas.vendor || 'Not Discovered'} />
          </div>
        </section>

        {/* Physical Location & Compliance Card */}
        <section className="space-y-3 border border-border bg-surface-1 p-4">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <Location size={15} className="text-sky-400" />
             <h4 className="text-[12px] font-bold tracking-tight text-foreground">Physical Location &amp; Compliance</h4>
          </div>
          <div className="space-y-0.5">
            <TechnicalRow
              label="Site"
              value={liveNas.site_name || 'Unassigned'}
              status={liveNas.site_name ? undefined : 'warning'}
            />
            <TechnicalRow
              label="Rack Position"
              value={
                liveNas.rack_name
                  ? `${liveNas.rack_name}${liveNas.rack_position ? ` — U${liveNas.rack_position}` : ''} (${liveNas.rack_face || 'front'})`
                  : 'Not Racked'
              }
            />
            <TechnicalRow
              label="RADIUS Secret"
              value={
                liveNas.is_enabled === false
                  ? 'Not Required (Bypass)'
                  : (liveNas.has_secret || (liveNas.secret && liveNas.secret !== ''))
                    ? 'Configured'
                    : 'Not Set'
              }
              status={
                liveNas.is_enabled === false
                  ? undefined
                  : (liveNas.has_secret || (liveNas.secret && liveNas.secret !== ''))
                    ? 'success'
                    : 'danger'
              }
              tooltip="RADIUS shared secret for RFC 2865 authentication"
            />
            <TechnicalRow
              label="Monitoring Mode"
              value={liveNas.is_monitored ? 'Telemetry Active' : 'Not Monitored'}
              status={liveNas.is_monitored ? 'success' : 'warning'}
            />
            <TechnicalRow
              label="Segment Tags"
              value={
                liveNas.tags && liveNas.tags.length > 0 ? (
                  <div className="flex flex-wrap justify-end gap-1">
                    {liveNas.tags.map(tag => (
                       <span key={tag} className="rounded-none border border-border bg-surface-1 px-1.5 py-0.5 text-[9.5px] font-bold font-mono text-foreground-secondary">
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="font-normal text-muted-foreground">Untagged</span>
                )
              }
            />
          </div>
        </section>
      </div>

      {/* Operational Role & Description */}
      {liveNas.description && (
        <section className="space-y-2 border border-border bg-surface-1 p-4">
          <div className="flex items-center gap-2 border-b border-border pb-2">
            <Security size={15} className="text-purple-400" />
             <h4 className="text-[12px] font-bold tracking-tight text-foreground">Operational Role</h4>
          </div>
          <p className="pt-1 text-[12px] font-medium leading-relaxed text-foreground-secondary">
            {liveNas.description}
          </p>
        </section>
      )}

      {/* Administrative Notes */}
      <section className="space-y-2 border border-border bg-surface-1 p-4">
        <div className="flex items-center gap-2 border-b border-border pb-2">
          <Notebook size={15} className="text-amber-400" />
             <h4 className="text-[12px] font-bold tracking-tight text-foreground">Administrative Notes &amp; Audit Comments</h4>
        </div>
        <p className="pt-1 text-[12px] font-medium leading-relaxed text-muted-foreground">
          {liveNas.comment || 'No operational notes documented for this network access server.'}
        </p>
      </section>
    </div>
  );
}
