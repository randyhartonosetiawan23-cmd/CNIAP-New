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
}

export const RegistryHeader: React.FC<RegistryHeaderProps> = ({
    icon = <ShieldCheck className="w-6 h-6 text-zinc-100" />,
    title,
    description,
    statusLabel,
    statusCount,
    totalCount,
    statusColor = 'success'
}) => {
    const colorMap = {
        success: 'bg-success',
        warning: 'bg-warning',
        danger: 'bg-destructive',
        neutral: 'bg-zinc-500'
    };

    const textColorMap = {
        success: 'text-success',
        warning: 'text-warning',
        danger: 'text-destructive',
        neutral: 'text-zinc-500'
    };

    return (
        <div className="flex flex-col gap-6 mb-4">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                    <div className="p-3.5 rounded-none bg-zinc-900 flex items-center justify-center border border-zinc-800 shadow-lg">
                        {icon}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-lg font-bold tracking-wider uppercase text-zinc-100 leading-none">
                            {title}
                        </h2>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <div className={cn("h-1.5 w-1.5 rounded-none", colorMap[statusColor])} />
                                <span className={cn("text-[10px] tracking-widest font-bold uppercase", textColorMap[statusColor])}>
                                    {statusCount} / {totalCount} {statusLabel}
                                </span>
                            </div>
                            <div className="w-px h-3 bg-zinc-700" />
                            <span className="text-[9px] text-zinc-200 tracking-widest font-semibold uppercase">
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

export const IndustrialSectionHeader: React.FC<{ title: string; count?: number | string; className?: string }> = ({ 
    title, 
    count,
    className 
}) => {
    return (
        <div className={cn("flex items-center justify-between mb-6", className)}>
            <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-zinc-500 rounded-none shrink-0" />
                <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-100">
                    {title}
                </span>
                {count !== undefined && (
                    <div className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700 text-[9px] font-bold tabular-nums text-zinc-200">
                        {count}
                    </div>
                )}
            </div>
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
            "rounded-none overflow-hidden border border-zinc-800/10 backdrop-blur-sm transition-all",
            transparent ? "bg-transparent border-transparent" : "bg-zinc-950",
            className
        )}>
            <div className={cn("p-8", transparent && "px-0")}>
                {children}
            </div>
        </div>
    );
};
