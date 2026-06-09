"use client";

// [2026-05-14] engineer@sistem.id
// CHANGE  : Modular StatusIcon (Specialized Pillar)
// REASON  : Unified health & semantic status visualization with pulse effects
// IMPACT  : Global status indicators, table rows, dashboards.
// REF     : ADR-008

import React, { memo } from "react";
import { cn } from "@/lib/utils";

export type StatusVariant = 
  | "operational" 
  | "warning" 
  | "critical" 
  | "offline" 
  | "maintenance" 
  | "unmanaged";

interface StatusIconProps {
  status: StatusVariant;
  pulse?: boolean;
  className?: string;
  showLabel?: boolean;
  customLabel?: string;
}

const STATUS_CONFIG: Record<StatusVariant, { color: string; bg: string; label: string }> = {
  operational: { color: "text-emerald-400", bg: "bg-emerald-500/10", label: "Active" },
  warning: { color: "text-amber-400", bg: "bg-amber-500/10", label: "Degraded" },
  critical: { color: "text-rose-400", bg: "bg-rose-500/10", label: "Critical" },
  offline: { color: "text-rose-400", bg: "bg-rose-500/10", label: "Offline" },
  maintenance: { color: "text-purple-400", bg: "bg-purple-500/10", label: "Maintenance" },
  unmanaged: { color: "text-zinc-500", bg: "bg-zinc-900", label: "Disabled" },
};

function StatusIconComponent({ 
  status, 
  pulse = false, 
  className, 
  showLabel = false,
  customLabel 
}: StatusIconProps) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.operational;
  // [2026-05-17] engineer@sistem.id
  // CHANGE  : Removed full uppercase all-caps and refined text to clean, natural casing.
  // REASON  : User feedback: 'Active' status look screaming/unnatural. Restores natural sentence casing.
  // IMPACT  : Global status labels presentation
  // REF     : none
  const label = customLabel || config.label;

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <div className="relative flex items-center justify-center">
        <div className={cn(
          "w-1.5 h-1.5 rounded-full z-10",
          config.color.replace("text-", "bg-")
        )} />
        {(pulse || status === "critical" || status === "offline") && (
          <div className={cn(
            "absolute w-3 h-3 rounded-full animate-ping opacity-40",
            config.bg.replace("/10", "/40")
          )} />
        )}
      </div>
      {showLabel && (
        <span className={cn(
          "text-[11px] font-semibold tracking-tight",
          config.color
        )}>
          {label}
        </span>
      )}
    </div>
  );
}

export const StatusIcon = memo(StatusIconComponent);
