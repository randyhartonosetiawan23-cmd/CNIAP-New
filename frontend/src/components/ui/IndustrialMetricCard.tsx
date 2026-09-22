// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the legacy industrial metric wrapper with the shared KPI contract.
// REASON  : The wrapper retained a separate elevated visual system and lacked the shared metric test contract.
// IMPACT  : Shared industrial metric presentation only; values and color semantics remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [2026-05-07] Antigravity
// CHANGE : Redesigned Metric Card for premium NOC fidelity; added status-aware accent bar and refined typography
// REASON : Standard industrial cards felt too 'flat'; new design provides instant visual context with glow effects
// IMPACT : Global telemetry (NAS, RADIUS, Hotspot)
// REF : NOC-PREMIUM-UI

import React from "react";
import { cn } from "@/lib/utils";

interface IndustrialMetricCardProps {
 title: string;
 value: string | number;
 subValue?: string;
 icon: React.ReactNode;
 color?: "success" | "warning" | "danger" | "info" | "neutral";
 loading?: boolean;
 className?: string;
}

export function IndustrialMetricCard({
 title,
 value,
 subValue,
 icon,
 color = "neutral",
 loading = false,
 className,
}: IndustrialMetricCardProps) {

 const colorConfig = {
 success: {
 border: "border-emerald-500/20",
 accent: "bg-emerald-500",
 text: "text-emerald-500",
 glow: "group-hover:shadow-none",
 bg: "hover:bg-surface-highlight"
 },
 warning: {
 border: "border-amber-500/20",
 accent: "bg-amber-500",
 text: "text-amber-500",
 glow: "group-hover:shadow-none",
 bg: "hover:bg-surface-highlight"
 },
 danger: {
 border: "border-rose-500/20",
 accent: "bg-rose-500",
 text: "text-rose-500",
 glow: "group-hover:shadow-none",
 bg: "hover:bg-surface-highlight"
 },
 info: {
 border: "border-blue-500/20",
 accent: "bg-blue-500",
 text: "text-blue-500",
 glow: "group-hover:shadow-none",
 bg: "hover:bg-surface-highlight"
 },
 neutral: {
 border: "border-border",
 accent: "bg-surface-highlight",
 text: "text-foreground-muted",
 glow: "group-hover:shadow-none",
 bg: "hover:bg-surface-highlight/20"
 },
 };

 const config = colorConfig[color];

 return (
 <div data-testid="metric-card" className={cn(
 "relative bg-surface-1 border border-border rounded-none px-5 py-5 flex flex-col justify-between group transition-colors duration-200 overflow-hidden min-h-[140px]",
 config.bg,
 config.glow,
 className
 )}>
 {/* Status Accent Bar */}
 <div className={cn(
 "absolute left-0 top-0 bottom-0 w-[3px] transition-opacity duration-200 opacity-40 group-hover:opacity-100",
 config.accent
 )} />

 {/* Background Decorative Icon */}
 <div className="absolute -right-2 -bottom-2 opacity-[0.03] pointer-events-none text-foreground">
 {icon}
 </div>

 <div className="flex flex-col gap-1 z-10">
 <div className="flex items-center justify-between mb-2">
 <div className="flex items-center gap-2.5">
 <div className={cn(
 "w-1.5 h-1.5 rounded-none animate-pulse",
 color === 'success' ? "bg-success" :
 color === 'warning' ? "bg-warning" :
 color === 'danger' ? "bg-destructive" :
 color === 'info' ? "bg-info" :
 "bg-surface-highlight shadow-transparent animate-none"
 )} />
 <span className="text-xs font-semibold tracking-tight text-foreground-muted group-hover:text-foreground-secondary transition-colors">
 {title}
 </span>
 </div>
 <div className={cn(
 "p-1.5 border transition-colors duration-200 rounded-none",
 config.border,
 config.text,
 "opacity-30 group-hover:opacity-100"
 )}>
 {React.isValidElement(icon)
 ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-3.5 h-3.5 stroke-[2px]" })
 : icon}
 </div>
 </div>
 
 <div className="flex flex-col gap-0.5 mt-2">
 <span className="text-2xl font-bold tracking-tight tabular-nums text-foreground transition-colors font-mono">
 {loading ? '—' : value}
 </span>
 {subValue && (
 <div className="flex items-center gap-2">
 <span className="text-xs text-foreground-muted font-medium tracking-tight opacity-80">
 {subValue}
 </span>
 </div>
 )}
 </div>
 </div>
 </div>
 );
}
