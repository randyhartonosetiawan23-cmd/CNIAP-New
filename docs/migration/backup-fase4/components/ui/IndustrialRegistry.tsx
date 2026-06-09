// [2026-05-04] Antigravity
// CHANGE  : Created IndustrialRegistry shared component system
// REASON  : Unify registry aesthetics and structural containers across the RADIUS management plane
// IMPACT  : All high-density data registries (NAS, Bandwidth, etc.)
// REF     : UI-UX-CONSOLIDATION-AUDIT

import React from 'react';
import { cn } from '@/lib/utils';
import { ShieldCheck } from 'lucide-react';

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
    icon = <ShieldCheck className="w-6 h-6 text-zinc-100" />,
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
        neutral: 'bg-zinc-500'
    };

    const textColorMap = {
        success: 'text-emerald-400', // Standardization with emerald-400
        warning: 'text-warning',
        danger: 'text-destructive',
        neutral: 'text-zinc-500'
    };

    return (
        <div className={cn("flex flex-col gap-2", className)}>
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                    <div className="p-3.5 rounded-none bg-zinc-950 flex items-center justify-center border border-zinc-800 shadow-sm ring-1 ring-zinc-800/50">
                        {icon}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-lg font-bold tracking-tight text-zinc-100 leading-none">
                            {title}
                        </h2>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <div className={cn("h-1.5 w-1.5 rounded-none", colorMap[statusColor])} />
                                <span className={cn("text-[10px] tracking-tight font-bold", textColorMap[statusColor])}>
                                    {statusCount} / {totalCount} {statusLabel.toLowerCase()}
                                </span>
                            </div>
                            <div className="w-px h-3 bg-zinc-800" />
                            <span className="text-[10px] text-zinc-500 font-semibold">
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
                        <div className="p-2.5 bg-zinc-900/50 border border-zinc-800/80 text-zinc-400 group-hover:text-primary transition-colors shadow-inner">
                            {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 16, strokeWidth: 2 }) : icon}
                        </div>
                    )}
                    <div className="flex flex-col">
                        <div className="flex items-center gap-3">
                            <h3 className="text-[13px] font-black tracking-[0.15em] text-zinc-100 uppercase leading-none">
                                {title}
                            </h3>
                            {count !== undefined && (
                                <div className="px-2 py-0.5 bg-primary/10 border border-primary/20 rounded-none text-[9px] font-black tabular-nums text-primary uppercase tracking-widest">
                                    {count} UNIT
                                </div>
                            )}
                        </div>
                        {subtitle && (
                            <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest mt-1.5 opacity-60">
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
            <div className="h-px w-full bg-gradient-to-r from-zinc-800 via-zinc-800/20 to-transparent" />
        </div>
    );
};

export const IndustrialRegistry: React.FC<IndustrialRegistryProps> = ({ 
    children, 
    className,
    transparent = false
}) => {
    return (
        <div className={cn(
            "rounded-none overflow-hidden transition-all relative",
            transparent ? "bg-transparent border-transparent p-0" : "bg-zinc-950 border border-zinc-800 shadow-xl p-6",
            className
        )}>
            {!transparent && <div className="absolute inset-0 bg-gradient-to-b from-white/[0.01] to-transparent pointer-events-none" />}
            <div className="relative z-10">
                {children}
            </div>
        </div>
    );
};
