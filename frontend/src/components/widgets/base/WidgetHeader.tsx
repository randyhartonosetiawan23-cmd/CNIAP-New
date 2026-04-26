/**
 * Standard Widget Header - CNIAP v2
 * 
 * Provides unified title, status indicator, and common actions.
 */

import React from 'react';
import { RefreshCw, Settings, Info, Radar, Network, ShieldCheck, Activity, ChartLine, Database, Cpu } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import type { WidgetStatus } from '@/types/widget-base';
import { cn } from '@/lib/utils';

interface WidgetHeaderProps {
    title: string;
    status?: WidgetStatus;
    lastUpdated?: Date;
    onRefresh?: () => void;
    onConfigure?: () => void;
    description?: string;
    guidance?: string;
    category?: 'monitoring' | 'network' | 'security' | 'traffic' | 'analytics' | 'system' | 'custom';
    className?: string;
    action?: React.ReactNode;
    style?: React.CSSProperties;
    meta?: { label: string; value: string }[];
}

export function WidgetHeader({
    title,
    status = 'idle',
    lastUpdated,
    onRefresh,
    onConfigure,
    description,
    guidance = 'Use settings to adjust scope, time range, and data source for this widget.',
    category,
    className,
    action,
    style,
    meta,
}: WidgetHeaderProps) {

    const categoryIcons = {
        monitoring: Radar,
        network: Network,
        security: ShieldCheck,
        traffic: Activity,
        analytics: ChartLine,
        system: Cpu,
        custom: Database,
    } as const;

    const CategoryIcon = category ? categoryIcons[category] : null;

    const getStatusColor = (s: WidgetStatus) => {
        switch (s) {
            case 'idle': return 'bg-emerald-500';
            case 'loading': return 'bg-blue-500 animate-pulse';
            case 'error': return 'bg-rose-500';
            case 'empty': return 'bg-amber-500';
            default: return 'bg-slate-500';
        }
    };

    return (
        <div className={cn(
            "flex items-center justify-between px-4 py-2.5 min-h-[48px]",
            className
        )} style={style}>
            <div className="flex items-center gap-3 overflow-hidden">
                <div className={cn(
                    "w-2 h-2 rounded-full shrink-0 shadow-lg transition-colors duration-500", 
                    getStatusColor(status),
                    status === 'loading' && "shadow-blue-500/50"
                )} />
                {CategoryIcon && (
                    <div className="w-6 h-6 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] flex items-center justify-center text-muted-foreground">
                        <CategoryIcon className="w-3.5 h-3.5" />
                    </div>
                )}
                <div className="flex flex-col overflow-hidden">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold tracking-tight text-foreground/90 truncate">{title}</h3>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Widget guidance">
                                    <Info className="w-3 h-3" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                                <div className="max-w-xs text-xs space-y-1">
                                    {description && (
                                        <p className="text-foreground font-medium">{description}</p>
                                    )}
                                    <p className="text-muted-foreground">{guidance}</p>
                                </div>
                            </TooltipContent>
                        </Tooltip>
                    </div>
                    {(lastUpdated || (meta && meta.length > 0)) && (
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground font-medium opacity-[0.8]">
                            {lastUpdated && (
                                <span>
                                    Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                </span>
                            )}
                            {meta && meta.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2">
                                    {meta.map((item) => (
                                        <span
                                            key={`${item.label}-${item.value}`}
                                            className="px-2 py-0.5 rounded-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] uppercase tracking-[0.2em] text-[9px]"
                                        >
                                            {item.label}: <span className="text-foreground/80">{item.value}</span>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>


            <div className="flex items-center gap-1 shrink-0 ml-2">
                {action && (
                    <div className="mr-2">
                        {action}
                    </div>
                )}
                {onRefresh && (
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={onRefresh}
                        className={cn(
                            "h-7 w-7 text-muted-foreground hover:text-primary hover:bg-[rgba(6,182,212,0.05)] transition-all",
                             status === 'loading' && "text-blue-400"
                        )}
                    >
                        <RefreshCw className={cn("w-3.5 h-3.5", status === 'loading' && "animate-spin")} />
                    </Button>
                )}
                {onConfigure && (
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={onConfigure}
                        className="h-7 w-7 text-muted-foreground hover:text-amber-500 hover:bg-amber-500/5 transition-all"
                    >
                        <Settings className="w-3.5 h-3.5" />
                    </Button>
                )}
            </div>
        </div >
    );
}
