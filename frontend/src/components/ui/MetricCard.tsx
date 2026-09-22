// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove decorative gradients and glow-like KPI ornaments from shared metric cards.
// REASON  : KPI variants still diverged from the flat NAS surface and introduced non-semantic visual noise.
// IMPACT  : Shared metric presentation only; values, loading state, callbacks, and chart data remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Match compact KPI cards to the NAS operational typography and geometry baseline.
// REASON  : Compact cards still used 24px values and wider spacing than the shared NAS observability cards.
// IMPACT  : Compact MetricCard presentation only; values, loading state, callbacks, and data flow remain unchanged.
// REF     : RADIUS-SESSIONS-NAS-TYPOGRAPHY-2026-09-19

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared KPI card surfaces and interaction states.
// REASON  : KPI variants mixed legacy elevation, surfaces, and physical click scaling.
// IMPACT  : Shared MetricCard presentation only; KPI values, links, and click behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [2026-07-05] Antigravity
// CHANGE : Remove unused ArrowUpRight, ArrowDownRight imports and trendObj to resolve lint errors.
// REASON : Adhere to strict zero-warning linting standards.
// IMPACT : Clean component compile.
// REF : LINT-CLEANUP

import React from "react";
import { Card } from "./Card";
import { cn } from "@/lib/utils";

export interface MetricCardProps {
 title: string;
 value: string | number;
 subValue?: string;
 trend?: {
 value: number;
 isPositive: boolean;
 label?: string;
 } | number;
 icon?: React.ReactNode;
 className?: string;
 sparkline?: React.ReactNode;
 sparklineData?: number[];
 variant?: "default" | "compact" | "industrial";
 color?: "primary" | "success" | "warning" | "danger" | "info" | "neutral" | "secondary";
 loading?: boolean;
 action?: React.ReactNode;
 onClick?: () => void;
}

const HealthTimeline = ({ data, color }: { data: number[]; color: string }) => {
 if (data.length < 2) return null;
 return (
 <div className="flex gap-[0.5px] h-full items-end pb-1 px-1 relative group/timeline">
 {/* Subtle background track */}
  <div className="absolute inset-x-1 bottom-1 h-1/2 bg-surface-2 rounded-none -z-0" />
 
 {data.map((v, i) => (
 <div
 key={i}
  className="flex-1 rounded-none transition-[height,background-color,opacity] duration-700 ease-out z-10"
 style={{
 height: `${Math.max(v * 100, 4)}%`,
 backgroundColor: color,
 opacity: Math.max(v * 0.9, 0.1),
 }}
 />
 ))}
 </div>
 );
};

export const MetricCard: React.FC<MetricCardProps> = ({
 title,
 value,
 subValue,
 trend: _trend,
 icon,
 className,
 sparklineData,
 variant = "default",
 color = "primary",
 loading = false,
 action,
 onClick,
}) => {
 const colorStyles = {
  primary: "text-foreground",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
  neutral: "text-muted-foreground",
  secondary: "text-muted-foreground",
 };

 const hexColors = {
 primary: "hsl(var(--primary))",
 success: "hsl(var(--success))",
 warning: "hsl(var(--warning))",
 danger: "hsl(var(--destructive))",
 info: "hsl(var(--info))",
 neutral: "hsl(var(--muted-foreground))",
 secondary: "hsl(var(--secondary))",
 };

 if (loading) {
 return (
 <Card data-testid="metric-card" className={cn("p-6 flex flex-col gap-4 min-h-[140px] border border-border bg-surface-1 rounded-none", className)}>
 <div className="flex justify-between">
  <div className="h-4 w-24 bg-surface-2 animate-pulse rounded-none" />
  <div className="h-10 w-10 bg-surface-2 animate-pulse rounded-none" />
 </div>
  <div className="h-8 w-32 bg-surface-2 animate-pulse rounded-none" />
 </Card>
 );
 }

 // [2026-05-09] UNI-SPLUNK WIDGET VARIANT
 if (variant === "industrial") {
 return (
 <Card data-testid="metric-card"
 onClick={onClick}
 className={cn(
 "bg-surface-1 border border-border rounded-none p-5 group transition-colors relative overflow-hidden",
 onClick ? "cursor-pointer hover:border-border-strong hover:bg-surface-highlight" : "cursor-default",
 className
 )}
 >
 <div className="flex flex-col h-full justify-between relative z-10">
 <div className="space-y-3">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-2">
 <div className={cn(
  "w-1.5 h-1.5 rounded-none",
  color === 'success' ? "bg-success" :
  color === 'warning' ? "bg-warning" :
  color === 'danger' ? "bg-destructive" :
  "bg-primary"
 )} />
 <div className="text-[10px] font-bold text-muted-foreground tracking-tight group-hover:text-foreground-secondary transition-colors">
 {title}
 </div>
 </div>
 {icon && (
  <div className="text-muted-foreground group-hover:text-foreground-secondary transition-colors">
 {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 14, strokeWidth: 2.5 }) : icon}
 </div>
 )}
 </div>
 
 <div className="flex flex-col gap-1">
 <div className="flex items-baseline gap-2">
  <span className="text-3xl font-bold text-foreground tabular-nums leading-none tracking-tight font-mono group-hover:text-foreground-secondary transition-colors">
 {value}
 </span>
 {subValue && (
  <span className="text-[9px] font-semibold text-muted-foreground tracking-widest">
 {subValue}
 </span>
 )}
 </div>
 </div>
 </div>

 <div className="mt-6 flex flex-col gap-3">
 {sparklineData && (
  <div className="h-6 w-full opacity-20 group-hover:opacity-60 transition-opacity duration-500 border-b border-border/20">
 <HealthTimeline data={sparklineData} color={hexColors[color]} />
 </div>
 )}
 

 </div>
 </div>
 </Card>
 );
 }

 if (variant === "compact") {
 return (
 <Card data-testid="metric-card" className={cn(
  "relative overflow-hidden transition-colors group flex min-h-[118px] flex-col justify-between gap-4 p-3 border border-border bg-surface-1 rounded-none",
 onClick && "cursor-pointer hover:bg-surface-highlight hover:border-border-strong",
 className
 )} onClick={onClick}>
 <div className="flex items-center gap-3 z-10">
  {icon && <div className={cn("opacity-80", colorStyles[color])}>
 {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-4 h-4" }) : icon}
 </div>}
   <span className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground group-hover:text-foreground-secondary transition-colors">{title}</span>
 </div>

 <div className="flex flex-col gap-1.5 z-10 pt-1">
 <div className="flex items-baseline gap-2">
  <div className="text-[22px] font-bold tracking-tight text-foreground font-mono tabular-nums leading-none">{value}</div>

 </div>
  {subValue && <div className="text-[10px] text-muted-foreground font-semibold tracking-tight mt-0.5">{subValue}</div>}
 </div>

 {sparklineData && (
 <div className="absolute bottom-0 left-0 right-0 h-8 opacity-20 group-hover:opacity-40 transition-opacity pointer-events-none">
 <HealthTimeline data={sparklineData} color={hexColors[color]} />
 </div>
 )}
 </Card>
 );
 }

 return (
 <Card data-testid="metric-card"
 onClick={onClick}
 className={cn(
 "p-5 flex flex-col justify-between h-full min-h-[140px] relative group overflow-hidden border border-border bg-surface-1 rounded-none",
 onClick && "cursor-pointer hover:border-border-strong hover:bg-surface-highlight transition-colors",
 className
 )}
 >
 <div className="flex justify-between items-start gap-4 z-10">
 <div className="flex flex-col gap-2 min-w-0">
  <p className="text-[10px] font-semibold text-muted-foreground tracking-tight whitespace-nowrap">
 {title}
 </p>
 <div className="flex items-baseline gap-2 flex-wrap">
  <h3 className="text-[30px] font-bold text-foreground font-mono tracking-tighter tabular-nums leading-none whitespace-nowrap">
 {value}
 </h3>
  {subValue && <span className="text-[10px] text-muted-foreground font-semibold tracking-tight whitespace-nowrap">{subValue}</span>}
 </div>
 </div>
 {icon && (
 <div className={cn("opacity-90", colorStyles[color])}>
 {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: "w-5 h-5" }) : icon}
 </div>
 )}
 </div>

 {sparklineData && (
 <div className="mt-4 h-10 w-full opacity-60 z-10">
 <HealthTimeline data={sparklineData} color={hexColors[color]} />
 </div>
 )}

 {action && (
  <div className="mt-4 pt-3 border-t border-border z-20">
 {action}
 </div>
 )}
 </Card>
 );
};
