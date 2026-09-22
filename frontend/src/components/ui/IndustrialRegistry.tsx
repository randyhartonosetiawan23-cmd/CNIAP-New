// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared registry shells and section headers.
// REASON  : Registry surfaces used legacy zinc backgrounds, heavy depth, and oversized label tracking.
// IMPACT  : Shared registry presentation only; status and child-content contracts remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [2026-05-04] Antigravity
// CHANGE : Created IndustrialRegistry shared component system
// REASON : Unify registry aesthetics and structural containers across the RADIUS management plane
// IMPACT : All high-density data registries (NAS, Bandwidth, etc.)
// REF : UI-UX-CONSOLIDATION-AUDIT

import React from 'react';
import { cn } from '@/lib/utils';
import { ShieldCheck } from '@/lib/icons';

interface RegistryHeaderProps {
 icon?: React.ReactNode;
 title: string;
 description: string;
 statusLabel: string;
 statusCount: string | number;
 totalCount: string | number;
 statusColor?: 'success' | 'warning' | 'danger' | 'neutral';
 className?: string;
}

export const RegistryHeader: React.FC<RegistryHeaderProps> = ({
 icon = <ShieldCheck className="w-5 h-5 text-foreground" />,
 title,
 description,
 statusLabel,
 statusCount,
 totalCount,
 statusColor = 'success',
 className
}) => {
 const colorMap = {
 success: 'bg-emerald-500', // Standardization with emerald-500
 warning: 'bg-warning',
 danger: 'bg-destructive',
 neutral: 'bg-muted-foreground'
 };

 const textColorMap = {
 success: 'text-emerald-400', // Standardization with emerald-400
 warning: 'text-warning',
 danger: 'text-destructive',
 neutral: 'text-muted-foreground'
 };

 return (
 <div className={cn("flex flex-col gap-2", className)}>
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-6">
 <div className="p-3 rounded-none bg-surface-1 flex items-center justify-center border border-border shadow-none">
 {icon}
 </div>
 <div className="flex flex-col gap-1.5">
 <h2 className="text-base font-semibold tracking-tight text-foreground leading-none">
 {title}
 </h2>
 <div className="flex items-center gap-4">
 <div className="flex items-center gap-2">
 <div className={cn("h-1.5 w-1.5 rounded-none", colorMap[statusColor])} />
 <span className={cn("text-[10px] tracking-tight font-bold", textColorMap[statusColor])}>
 {statusCount} / {totalCount} {statusLabel.toLowerCase()}
 </span>
 </div>
 <div className="w-px h-3 bg-border" />
 <span className="text-xs text-muted-foreground font-medium">
 {description}
 </span>
 </div>
 </div>
 </div>
 </div>
 </div>
 );
};

interface IndustrialRegistryProps {
 children: React.ReactNode;
 className?: string;
 transparent?: boolean;
}

export const IndustrialSectionHeader: React.FC<{ 
 title: string; 
 subtitle?: string;
 count?: number | string; 
 className?: string;
 actions?: React.ReactNode;
 icon?: React.ReactNode;
}> = ({ 
 title, 
 subtitle,
 count,
 className,
 actions,
 icon
}) => {
 return (
 <div className={cn("flex flex-col gap-4 mb-8", className)}>
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-4">
 {icon && (
 <div className="p-2.5 bg-surface-2 border border-border text-muted-foreground group-hover:text-primary transition-colors shadow-none">
 {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 16, strokeWidth: 2 }) : icon}
 </div>
 )}
 <div className="flex flex-col">
 <div className="flex items-center gap-3">
 <h3 className="text-sm font-semibold tracking-tight text-foreground leading-none">
 {title}
 </h3>
 {count !== undefined && (
 <div className="px-2 py-0.5 bg-primary/10 border border-primary/20 rounded-none text-xs font-semibold tabular-nums text-primary tracking-tight">
 {count} UNIT
 </div>
 )}
 </div>
 {subtitle && (
 <span className="text-xs text-muted-foreground font-medium tracking-tight mt-1.5">
 {subtitle}
 </span>
 )}
 </div>
 </div>
 {actions && (
 <div className="flex items-center gap-2">
 {actions}
 </div>
 )}
 </div>
 <div className="h-px w-full bg-border" />
 </div>
 );
};

export const IndustrialRegistry: React.FC<IndustrialRegistryProps> = ({ 
 children, 
 className,
 transparent = false
}) => {
 return (
 <div data-testid="industrial-registry" className={cn(
 "rounded-none overflow-hidden transition-colors relative",
 transparent ? "bg-transparent border-transparent p-0" : "bg-surface-1 border border-border shadow-none p-5",
 className
 )}>
 <div className="relative z-10">
 {children}
 </div>
 </div>
 );
};
