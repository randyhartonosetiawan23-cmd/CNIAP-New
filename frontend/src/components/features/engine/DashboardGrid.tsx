"use client";

import { useWidgetRegistry } from "@/context/WidgetRegistryContext";
import { Responsive } from "react-grid-layout";
import { WidgetContainer } from "./WidgetContainer";
import { ScopeSelector } from "./ScopeSelector";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useMemo, useRef } from "react";
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';

import { DashboardTabs } from "@/components/features/dashboard/DashboardTabs";
import { PageHeader } from "@/components/layout/PageHeader";
import { LayoutDashboard, PenTool, CheckCircle2, Minimize, Maximize, Plus, X, Search, CloudCheck } from "lucide-react";
import type { WidgetDefinition, WidgetInstance } from "@/types/widget";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { useLayout } from "@/context/LayoutContext";
import { NOCIntelligenceBar } from "@/components/features/noc/NOCIntelligenceBar";
import { Card } from "@/components/ui/Card";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/Tooltip";
import { MonitoringFilter } from "@/components/features/monitoring/MonitoringFilter";

// Custom hook to measure width for RGL
function useWidth() {
    const [width, setWidth] = useState(1200);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;

        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setWidth(entry.contentRect.width);
            }
        });

        resizeObserver.observe(element);
        return () => resizeObserver.disconnect();
    }, []);

    return { width, ref };
}

interface DashboardGridProps {
    title?: string;
    subtitle?: string;
}

export function DashboardGrid({ title, subtitle }: DashboardGridProps) {
    // Destructure new Dashboard props
    const { activeDashboard, definitions, saveLayout, addWidgetInstance } = useWidgetRegistry();
    const { isTheaterMode, toggleTheaterMode } = useLayout();

    const [isMounted, setIsMounted] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [isWidgetPanelOpen, setIsWidgetPanelOpen] = useState(false);
    const [widgetSearchQuery, setWidgetSearchQuery] = useState("");
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [showSavedIndicator, setShowSavedIndicator] = useState(false);

    // Use custom width hook
    const { width, ref: containerRef } = useWidth();
    
    // Show saved indicator when dashboard changes
    useEffect(() => {
        if (!isMounted) return;

        let hideTimer: ReturnType<typeof setTimeout> | null = null;
        const showTimer = setTimeout(() => {
            setShowSavedIndicator(true);
            hideTimer = setTimeout(() => setShowSavedIndicator(false), 2000);
        }, 0);

        return () => {
            clearTimeout(showTimer);
            if (hideTimer) clearTimeout(hideTimer);
        };
    }, [activeDashboard, isMounted]);

    // Filter definitions based on search query
    const categorySummary = useMemo(() => {
        const counts = definitions.reduce<Record<string, number>>((acc: Record<string, number>, def: WidgetDefinition) => {
            acc[def.category] = (acc[def.category] || 0) + 1;
            return acc;
        }, {});
        const categories = Object.keys(counts).sort();
        return {
            categories,
            counts,
            total: definitions.length,
        };
    }, [definitions]);

    const filteredDefinitions = definitions.filter((def: WidgetDefinition) => {
        const matchesQuery =
            def.name.toLowerCase().includes(widgetSearchQuery.toLowerCase()) ||
            def.description.toLowerCase().includes(widgetSearchQuery.toLowerCase()) ||
            def.category.toLowerCase().includes(widgetSearchQuery.toLowerCase());
        const matchesCategory = selectedCategory === 'all' || def.category === selectedCategory;
        return matchesQuery && matchesCategory;
    });

    // Group widgets by category
    const groupedDefinitions = filteredDefinitions.reduce((acc: Record<string, WidgetDefinition[]>, def: WidgetDefinition) => {
        const cat = def.category;
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(def);
        return acc;
    }, {} as Record<string, WidgetDefinition[]>);

    const handleAddWidget = (defId: string) => {
        addWidgetInstance(defId);
        setIsWidgetPanelOpen(false);
        setWidgetSearchQuery("");
    };

    useEffect(() => {
        const timer = setTimeout(() => setIsMounted(true), 0);
        return () => clearTimeout(timer);
    }, []);

    // Get instances from the active dashboard or empty array
    const instances = activeDashboard?.layout || [];

    // Transform instances to RGL layout format
    const layouts = {
        lg: instances.map((i: WidgetInstance) => ({ i: i.id, x: i.layout.x, y: i.layout.y, w: i.layout.w, h: i.layout.h }))
    };

    const handleLayoutChange = (currentLayout: readonly { i: string; x: number; y: number; w: number; h: number }[]) => {
        // Only update if mounted to avoid hydration mismatch
        if (!isMounted || !activeDashboard) return;

        // Map back to our WidgetInstance format
        const newInstances = instances.map((inst: WidgetInstance) => {
            const layoutItem = currentLayout.find((l: { i: string; x: number; y: number; w: number; h: number }) => l.i === inst.id);
            if (layoutItem) {
                return {
                    ...inst,
                    layout: { x: layoutItem.x, y: layoutItem.y, w: layoutItem.w, h: layoutItem.h }
                };
            }
            return inst;
        });
        saveLayout(newInstances);
    };

    if (!isMounted) return (
        <div className="px-4 md:px-8 pb-24 min-h-screen">
            <div className="pt-8 mb-6 space-y-2">
                <div className="h-8 w-64 rounded-lg bg-[rgba(255,255,255,0.05)] animate-pulse" />
                <div className="h-4 w-96 rounded-md bg-[rgba(255,255,255,0.05)] animate-pulse" />
            </div>
            <div className="flex gap-2 mb-6">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-9 w-36 rounded-full bg-[rgba(255,255,255,0.05)] animate-pulse" style={{ animationDelay: `${i * 0.1}s` }} />
                ))}
            </div>
            <div className="grid grid-cols-12 gap-4">
                <div className="col-span-12 h-24 rounded-2xl bg-[rgba(255,255,255,0.05)] animate-pulse" />
                <div className="col-span-8 h-64 rounded-2xl bg-[rgba(255,255,255,0.05)] animate-pulse" style={{ animationDelay: '0.1s' }} />
                <div className="col-span-4 h-64 rounded-2xl bg-[rgba(255,255,255,0.05)] animate-pulse" style={{ animationDelay: '0.15s' }} />
                <div className="col-span-6 h-48 rounded-2xl bg-[rgba(255,255,255,0.05)] animate-pulse" style={{ animationDelay: '0.2s' }} />
                <div className="col-span-6 h-48 rounded-2xl bg-[rgba(255,255,255,0.05)] animate-pulse" style={{ animationDelay: '0.25s' }} />
            </div>
        </div>
    );

    // Safety check if something is wrong with registry
    if (!activeDashboard) return <div className="p-10 text-center text-slate-500">No active dashboard found. Please create one.</div>;

    return (
        <div ref={containerRef} className={cn(
            "pb-24 transition-all duration-700 min-h-screen bg-[#0a0b0e] bg-[radial-gradient(#1f2230_1px,transparent_1px)] bg-[size:32px_32px] rounded-md",
            isTheaterMode ? "pt-10 bg-[#050505] px-4 md:px-10" : ""
        )}>
            {/* Standardized Page Header - Hidden in Theater Mode */}
            {!isTheaterMode && (
                <PageHeader
                    title={<>{title || "Operations Center"}</>}
                    subtitle={<>{subtitle || "Real-time network telemetry and infrastructure health monitoring."}</>}
                    icon={LayoutDashboard}
                    breadcrumbs={[
                        { label: "Dashboard", href: "/dashboard" },
                        { label: activeDashboard.name || "Overview" }
                    ]}
                    actions={
                        <div className="flex items-center gap-3">
                            <ScopeSelector />

                            <AnimatePresence>
                                {showSavedIndicator && (
                                    <motion.div
                                        initial={{ opacity: 0, x: 10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0 }}
                                        className="flex items-center gap-1.5 text-emerald-500 text-[10px] font-bold uppercase tracking-widest bg-emerald-500/5 px-3 py-1.5 rounded-md border border-emerald-500/20"
                                    >
                                        <CloudCheck className="w-3.5 h-3.5" />
                                        <span>Sync Complete</span>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            <Button
                                onClick={toggleTheaterMode}
                                variant={isTheaterMode ? "default" : "outline"}
                                className="h-8 gap-2 bg-[#0a0b0e] border-[#1f2230] hover:bg-[#161922] text-[10px] font-bold uppercase tracking-widest rounded-md"
                            >
                                {isTheaterMode ? (
                                    <>
                                        <Minimize size={14} />
                                        <span>Exit NOC View</span>
                                    </>
                                ) : (
                                    <>
                                        <Maximize size={14} />
                                        <span>NOC Theater</span>
                                    </>
                                )}
                            </Button>

                            <Button
                                onClick={() => setIsEditing(!isEditing)}
                                variant={isEditing ? "default" : "outline"}
                                className={cn(
                                    "h-8 gap-2 text-[10px] font-bold uppercase tracking-widest rounded-md",
                                    isEditing ? "bg-blue-600 hover:bg-blue-700" : "bg-[#0a0b0e] border-[#1f2230] hover:bg-[#161922]"
                                )}
                            >
                                {isEditing ? (
                                    <>
                                        <CheckCircle2 size={14} />
                                        <span>Commit Layout</span>
                                    </>
                                ) : (
                                    <>
                                        <PenTool size={14} />
                                        <span>Customize</span>
                                    </>
                                )}
                            </Button>

                            {isEditing && (
                                <Button
                                    onClick={() => setIsWidgetPanelOpen(true)}
                                    variant="default"
                                    className="h-8 gap-2 bg-blue-600 hover:bg-blue-700 text-[10px] font-bold uppercase tracking-widest rounded-md"
                                >
                                    <Plus size={14} />
                                    <span>Add Logic</span>
                                </Button>
                            )}
                        </div>
                    }
                />
            )}

            {/* Widget Selection Panel */}
            <AnimatePresence>
                {isWidgetPanelOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
                        onClick={() => setIsWidgetPanelOpen(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0, y: 20 }}
                            transition={{ type: "spring", damping: 25, stiffness: 300 }}
                            className="w-full max-w-4xl max-h-[85vh] overflow-hidden"
                            onClick={e => e.stopPropagation()}
                        >
                            <Card className="p-6 bg-surface/95 backdrop-blur-xl border border-[rgba(255,255,255,0.1)]">
                                {/* Header */}
                                <div className="flex items-center justify-between mb-6">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2 rounded-xl bg-[rgba(6,182,212,0.2)]">
                                            <Plus className="w-6 h-6 text-primary" />
                                        </div>
                                        <div>
                                            <h2 className="text-xl font-bold">Add Widget</h2>
                                            <p className="text-sm text-muted-foreground">
                                                Choose a widget to add to your dashboard
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => setIsWidgetPanelOpen(false)}
                                        className="hover:bg-[rgba(255,255,255,0.1)]"
                                    >
                                        <X className="w-5 h-5" />
                                    </Button>
                                </div>

                                {/* Category Filters */}
                                <div className="flex flex-wrap gap-2 mb-4">
                                    <button
                                        onClick={() => setSelectedCategory('all')}
                                        className={cn(
                                            "px-3 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-widest border transition-all",
                                            selectedCategory === 'all'
                                                ? "bg-[rgba(6,182,212,0.2)] border-primary text-primary"
                                                : "bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.1)]"
                                        )}
                                    >
                                        All
                                        <span className="ml-2 text-[10px] opacity-70">{categorySummary.total}</span>
                                    </button>
                                    {categorySummary.categories.map((cat: string) => (
                                        <button
                                            key={cat}
                                            onClick={() => setSelectedCategory(cat)}
                                            className={cn(
                                                "px-3 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-widest border transition-all",
                                                selectedCategory === cat
                                                    ? "bg-[rgba(6,182,212,0.2)] border-primary text-primary"
                                                    : "bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.1)]"
                                            )}
                                        >
                                            {cat}
                                            <span className="ml-2 text-[10px] opacity-70">{categorySummary.counts[cat]}</span>
                                        </button>
                                    ))}
                                </div>

                                {/* Search */}
                                <div className="relative mb-6">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                                    <input
                                        type="text"
                                        placeholder="Search widgets, categories, data sources..."
                                        value={widgetSearchQuery}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setWidgetSearchQuery(e.target.value)}
                                        className="w-full h-10 pl-10 pr-4 rounded-lg bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] text-sm focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)] focus:border-[rgba(6,182,212,0.5)] transition-all"
                                    />
                                </div>

                                {/* Widget Grid by Category */}
                                <div className="max-h-[55vh] overflow-y-auto space-y-6 pr-2 custom-scrollbar">
                                    {Object.entries(groupedDefinitions).map(([category, widgets]) => (
                                        <div key={category}>
                                            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                                                <span className="w-2 h-2 rounded-full bg-[rgba(6,182,212,0.5)]" />
                                                {category}
                                            </h3>
                                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                                {widgets.map((def: WidgetDefinition) => (
                                                    <motion.button
                                                        key={def.id}
                                                        whileHover={{ scale: 1.02 }}
                                                        whileTap={{ scale: 0.98 }}
                                                        onClick={() => handleAddWidget(def.id)}
                                                        className="p-4 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] hover:border-[rgba(6,182,212,0.3)] hover:bg-[rgba(255,255,255,0.1)] text-left transition-all group"
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            <div className="p-2 rounded-lg bg-[rgba(6,182,212,0.1)] text-primary group-hover:bg-[rgba(6,182,212,0.2)] transition-colors">
                                                                <def.icon className="w-4 h-4" />
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <h4 className="font-semibold text-sm truncate">
                                                                        {def.name}
                                                                    </h4>
                                                                    <Tooltip>
                                                                        <TooltipTrigger asChild>
                                                                            <button className="text-muted-foreground hover:text-foreground transition-colors">i</button>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent side="top" className="max-w-xs text-xs">
                                                                            {def.description}
                                                                        </TooltipContent>
                                                                    </Tooltip>
                                                                </div>
                                                                <p className="text-[10px] text-muted-foreground mt-1 uppercase tracking-widest">
                                                                    {def.type} • {def.category}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </motion.button>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                    {Object.keys(groupedDefinitions).length === 0 && (
                                        <div className="py-12">
                                            <WidgetStates.Empty
                                                variant="no-results"
                                                title="No widgets found"
                                                message={`No widgets matching "${widgetSearchQuery}".`}
                                                help="Try a different keyword or category."
                                            />
                                        </div>
                                    )}
                                </div>
                            </Card>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* NOC Intelligence Center - Unified Alerting */}
            <NOCIntelligenceBar />

            {/* Floating Exit NOC Mode Button (Theater Mode Only) */}
            {isTheaterMode && (
                <div className="fixed top-6 right-6 z-[100] animate-in fade-in slide-in-from-top-4 duration-700">
                    <Button
                        onClick={() => toggleTheaterMode()}
                        variant="ghost"
                        className="h-10 pl-2 pr-4 rounded-full bg-[rgba(0,0,0,0.4)] backdrop-blur-xl border border-[rgba(255,255,255,0.1)] text-muted-foreground hover:text-white hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] hover:shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all duration-500 gap-3 group"
                    >
                        <div className="flex items-center justify-center w-6 h-6 rounded-full bg-[rgba(255,255,255,0.05)] group-hover:bg-[rgba(255,255,255,0.1)] transition-colors border border-[rgba(255,255,255,0.05)]">
                             <Minimize className="w-3 h-3 text-[rgba(255,255,255,0.7)] group-hover:text-white transition-colors" />
                        </div>
                        <span className="text-xs font-medium tracking-widest opacity-80 group-hover:opacity-100">EXIT VIEW</span>
                    </Button>
                </div>
            )}

            {/* Tabs Navigation - Hidden in Theater Mode */}
            {!isTheaterMode && (
                <div className="mb-6">
                    <DashboardTabs />
                </div>
            )}

            {/* Global Monitoring Filter - Hidden in Theater Mode */}
            {!isTheaterMode && (
                <div className="mb-6">
                    <MonitoringFilter 
                        granularity="day"
                        onGranularityChange={() => {}}
                        onRefresh={() => {}}
                    />
                </div>
            )}

            <Responsive
                className="layout"
                layouts={layouts}
                width={width}
                breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
                cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
                rowHeight={92}
                // @ts-expect-error - isDraggable/isResizable are valid but types may be missing in current version
                isDraggable={isEditing}
                isResizable={isEditing}
                draggableHandle=".draggable-handle"
                onLayoutChange={handleLayoutChange}
                margin={[16, 16]}
            >
                {instances.map((instance: WidgetInstance, idx: number) => {
                    const def = definitions.find((d: WidgetDefinition) => d.id === instance.definitionId);
                    if (!def) return null;

                    const WidgetComponent = def.component;

                    return (
                        <div key={instance.id}>
                            <motion.div
                                initial={{ opacity: 0, scale: 0.98, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                transition={{
                                    duration: 0.4,
                                    delay: Math.min(idx * 0.05, 1),
                                    ease: [0.22, 1, 0.36, 1]
                                }}
                                className="h-full w-full"
                            >
                                <WidgetContainer
                                    instance={instance}
                                    definition={def}
                                    isEditing={isEditing}
                                >
                                    <WidgetComponent
                                        id={instance.id}
                                        config={instance.config}
                                    />
                                </WidgetContainer>
                            </motion.div>
                        </div>
                    );
                })}
            </Responsive>
        </div>
    );
}
