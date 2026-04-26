"use client";

import { cn } from "@/lib/utils";
import type { WidgetDefinition, WidgetInstance } from "@/types/widget";
import { Copy, GripHorizontal, Info, MoreHorizontal, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useWidgetRegistry } from "@/context/WidgetRegistryContext";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/Popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/Tooltip";

interface WidgetContainerProps {
    instance: WidgetInstance;
    definition: WidgetDefinition;
    isEditing: boolean;
    children: React.ReactNode;
}

export function WidgetContainer({ instance, definition, isEditing, children }: WidgetContainerProps) {
    const { removeWidgetInstance, addWidgetInstance } = useWidgetRegistry();
    const [showSettings, setShowSettings] = useState(false);

    // Dynamic Title (Global or Local Scope)
    const title = instance.config.title || definition.name;
    const scopeLabel = instance.config.scope?.label; // e.g. "Gedung A"
    const refreshInterval = instance.config.refreshInterval ?? definition.defaultConfig.refreshInterval;
    const dataSourceProvider = typeof (instance.config as { dataSource?: { provider?: string } })?.dataSource?.provider === "string"
        ? (instance.config as { dataSource?: { provider?: string } }).dataSource?.provider
        : typeof (definition.defaultConfig as { dataSource?: { provider?: string } })?.dataSource?.provider === "string"
            ? (definition.defaultConfig as { dataSource?: { provider?: string } }).dataSource?.provider
            : undefined;
    const hasMeta = Boolean(scopeLabel || refreshInterval || dataSourceProvider);

    return (
        <div
            className={cn(
                "h-full flex flex-col rounded-xl overflow-hidden relative group transition-all duration-300",
                "glass-card border-[rgba(255,255,255,0.05)]", // Base glass style
                !isEditing && "hover:shadow-neon hover:border-[rgba(6,182,212,0.3)]", // Hover glow effect
                isEditing && "border-dashed border-[rgba(6,182,212,0.4)] bg-[rgba(6,182,212,0.05)]"
            )}
        >
            {/* DRAG HANDLE & HEADER - "Stealth" Transparency */}
            <div className={cn(
                "px-4 pt-3 pb-2 flex items-start justify-between select-none z-20",
                "bg-gradient-to-b from-[rgba(255,255,255,0.05)] to-transparent backdrop-blur-[2px]",
                isEditing ? "cursor-move draggable-handle bg-[rgba(6,182,212,0.1)]" : "draggable-handle"
            )}>
                <div className="flex flex-col gap-1 overflow-hidden">
                    <div className="flex items-center gap-2 overflow-hidden">
                        <div className="p-1.5 rounded-md bg-[rgba(255,255,255,0.05)] ring-1 ring-[rgba(255,255,255,0.1)] group-hover:bg-[rgba(6,182,212,0.2)] group-hover:ring-[rgba(6,182,212,0.4)] transition-colors">
                            <definition.icon className="w-3.5 h-3.5 text-foreground/80 group-hover:text-primary transition-colors" />
                        </div>
                        <span className="text-sm font-semibold tracking-tight truncate text-foreground/90 group-hover:text-foreground transition-colors">
                            {title}
                        </span>
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <button className="text-muted-foreground hover:text-foreground transition-colors">
                                        <Info className="w-3.5 h-3.5" />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom" className="max-w-xs text-xs">
                                <div className="space-y-1">
                                    <div className="font-semibold text-foreground">{definition.name}</div>
                                    <div className="text-muted-foreground">{definition.description}</div>
                                    <div className="mt-2 grid gap-1 text-[11px]">
                                        {dataSourceProvider && (
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-muted-foreground">Source</span>
                                                <span className="text-foreground font-medium uppercase tracking-wide">{dataSourceProvider}</span>
                                            </div>
                                        )}
                                        {typeof refreshInterval === "number" && (
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-muted-foreground">Refresh</span>
                                                <span className="text-foreground font-medium">{refreshInterval}s</span>
                                            </div>
                                        )}
                                        {scopeLabel && (
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-muted-foreground">Scope</span>
                                                <span className="text-foreground font-medium">{scopeLabel}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>
                    {hasMeta && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {scopeLabel && (
                                <span className="text-[10px] bg-[rgba(6,182,212,0.1)] text-primary border border-[rgba(6,182,212,0.2)] px-1.5 py-0.5 rounded font-mono truncate max-w-[120px]">
                                    {scopeLabel}
                                </span>
                            )}
                            {typeof refreshInterval === "number" && (
                                <span className="text-[10px] bg-[rgba(16,185,129,0.1)] text-emerald-400 border border-[rgba(16,185,129,0.2)] px-1.5 py-0.5 rounded font-semibold">
                                    Refresh {refreshInterval}s
                                </span>
                            )}
                            {dataSourceProvider && (
                                <span className="text-[10px] bg-[rgba(255,255,255,0.05)] text-muted-foreground border border-[rgba(255,255,255,0.1)] px-1.5 py-0.5 rounded uppercase tracking-wide">
                                    {dataSourceProvider}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* CONTROLS (Only visible on hover or editing) */}
                <div className={cn(
                    "flex items-center gap-1 transition-all duration-200",
                    isEditing || showSettings ? "opacity-100 translate-x-0" : "opacity-0 translate-x-4 group-hover:opacity-100 group-hover:translate-x-0"
                )}>
                    {isEditing && (
                        <div className="mr-2 text-muted-foreground">
                            <GripHorizontal className="w-4 h-4" />
                        </div>
                    )}

                    {/* Actions Menu */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-[rgba(255,255,255,0.1)] hover:text-primary">
                                <MoreHorizontal className="w-4 h-4" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-40 p-1 glass border-[rgba(255,255,255,0.1)]" align="end">
                            <div className="flex flex-col gap-0.5">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start h-8 px-2 text-xs hover:bg-[rgba(255,255,255,0.1)]"
                                    onClick={() => setShowSettings(true)}
                                >
                                    <Settings2 className="w-3.5 h-3.5 mr-2" /> Settings
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start h-8 px-2 text-xs hover:bg-[rgba(255,255,255,0.1)]"
                                    onClick={() => addWidgetInstance(definition.id)}
                                >
                                    <Copy className="w-3.5 h-3.5 mr-2" /> Duplicate
                                </Button>
                                <div className="h-px bg-[rgba(255,255,255,0.1)] my-1" />
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="justify-start h-8 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                                    onClick={() => removeWidgetInstance(instance.id)}
                                >
                                    <Trash2 className="w-3.5 h-3.5 mr-2" /> Remove
                                </Button>
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            {/* WIDGET CONTENT - Transparent to let glass effect show through */}
            <div className="flex-1 overflow-auto relative z-10 scrollbar-hide">
                {children}
            </div>

            {/* EDIT OVERLAY */}
            {isEditing && (
                <div className="absolute inset-0 bg-[rgba(6,182,212,0.05)] pointer-events-none border-2 border-[rgba(6,182,212,0.2)] rounded-xl z-30 animate-pulse" />
            )}
        </div>
    );
}
