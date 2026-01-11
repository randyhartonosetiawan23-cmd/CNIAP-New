"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { WIDGET_REGISTRY } from "@/components/dashboard/widgets/WidgetRegistry";

// =============================================================================
// TYPES
// =============================================================================

export interface WidgetConfig {
    id: string;
    name: string;
    type: "stat" | "chart" | "gauge" | "table" | "map" | "custom";
    visible: boolean;
    order: number;
    size: "small" | "medium" | "large" | "full";
    refreshInterval?: number; // seconds
    settings?: Record<string, unknown>;
}

export interface DashboardLayout {
    id: string;
    name: string;
    widgets: WidgetConfig[];
}

interface WidgetContextType {
    layouts: DashboardLayout[];
    activeLayout: DashboardLayout | null;
    setActiveLayout: (id: string) => void;
    updateWidget: (widgetId: string, updates: Partial<WidgetConfig>) => void;
    toggleWidget: (widgetId: string) => void;
    addWidget: (definitionId: string) => void;
    removeWidget: (widgetId: string) => void;
    reorderWidgets: (startIndex: number, endIndex: number) => void;
    resetLayout: () => void;
    saveLayout: () => void;
    isEditMode: boolean;
    setEditMode: (mode: boolean) => void;
}

// =============================================================================
// DEFAULT LAYOUTS
// =============================================================================

const DEFAULT_MONITORING_WIDGETS: WidgetConfig[] = [
    { id: "bandwidth", name: "Bandwidth", type: "stat", visible: true, order: 0, size: "small" },
    { id: "online-hosts", name: "Online Hosts", type: "stat", visible: true, order: 1, size: "small" },
    { id: "active-alerts", name: "Active Alerts", type: "stat", visible: true, order: 2, size: "small" },
    { id: "ai-confidence", name: "AI Confidence", type: "stat", visible: true, order: 3, size: "small" },
    { id: "problems", name: "Active Problems", type: "table", visible: true, order: 4, size: "large" },
    { id: "health", name: "System Health", type: "gauge", visible: true, order: 5, size: "medium" },
    { id: "throughput", name: "Throughput", type: "chart", visible: true, order: 6, size: "large" },
    { id: "cpu-trend", name: "CPU Trend", type: "chart", visible: true, order: 7, size: "medium" },
    { id: "memory-trend", name: "Memory Trend", type: "chart", visible: true, order: 8, size: "medium" },
    { id: "traffic-anomalies", name: "Traffic Anomalies", type: "table", visible: true, order: 9, size: "medium" },
    { id: "device-anomalies", name: "Device Anomalies", type: "table", visible: true, order: 10, size: "medium" },
];

const DEFAULT_LAYOUTS: DashboardLayout[] = [
    { id: "monitoring", name: "Monitoring Dashboard", widgets: DEFAULT_MONITORING_WIDGETS },
    { id: "compact", name: "Compact View", widgets: DEFAULT_MONITORING_WIDGETS.filter(w => ["stat", "gauge"].includes(w.type)) },
];

const STORAGE_KEY = "cniap-widget-config";

// =============================================================================
// CONTEXT
// =============================================================================

const WidgetContext = createContext<WidgetContextType | undefined>(undefined);

export function WidgetProvider({ children }: { children: React.ReactNode }) {
    const [layouts, setLayouts] = useState<DashboardLayout[]>(DEFAULT_LAYOUTS);
    const [activeLayoutId, setActiveLayoutId] = useState<string>("monitoring");
    const [isEditMode, setEditMode] = useState(false);

    // Load from localStorage on mount
    useEffect(() => {
        if (typeof window === "undefined") return;
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                // Defer state update to avoid synchronous render warning
                setTimeout(() => {
                    if (parsed.layouts) setLayouts(parsed.layouts);
                    if (parsed.activeLayoutId) setActiveLayoutId(parsed.activeLayoutId);
                }, 0);
            } catch {
                console.warn("Failed to parse widget config from localStorage");
            }
        }
    }, []);

    const activeLayout = useMemo(
        () => layouts.find(l => l.id === activeLayoutId) || null,
        [layouts, activeLayoutId]
    );

    const setActiveLayout = useCallback((id: string) => {
        setActiveLayoutId(id);
    }, []);

    const updateWidget = useCallback((widgetId: string, updates: Partial<WidgetConfig>) => {
        setLayouts(prev => prev.map(layout => ({
            ...layout,
            widgets: layout.widgets.map(widget =>
                widget.id === widgetId ? { ...widget, ...updates } : widget
            )
        })));
    }, []);

    const toggleWidget = useCallback((widgetId: string) => {
        updateWidget(widgetId, { visible: !activeLayout?.widgets.find(w => w.id === widgetId)?.visible });
    }, [updateWidget, activeLayout]);

    const reorderWidgets = useCallback((startIndex: number, endIndex: number) => {
        setLayouts(prev => prev.map(layout => {
            if (layout.id !== activeLayoutId) return layout;
            const widgets = [...layout.widgets];
            const [removed] = widgets.splice(startIndex, 1);
            widgets.splice(endIndex, 0, removed);
            return {
                ...layout,
                widgets: widgets.map((w, idx) => ({ ...w, order: idx }))
            };
        }));
    }, [activeLayoutId]);

    const resetLayout = useCallback(() => {
        setLayouts(DEFAULT_LAYOUTS);
        localStorage.removeItem(STORAGE_KEY);
    }, []);

    const saveLayout = useCallback(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ layouts, activeLayoutId }));
    }, [layouts, activeLayoutId]);

    const addWidget = useCallback((definitionId: string) => {
        const layout = activeLayout;
        if (!layout) return;

        const definition = WIDGET_REGISTRY.find(d => d.id === definitionId);
        if (!definition) {
            console.error("Widget definition not found:", definitionId);
            return;
        }

        const newWidget: WidgetConfig = {
            id: `${definitionId}-${Date.now()}`,
            name: definition.name,
            type: definition.type as WidgetConfig["type"],
            visible: true,
            order: layout.widgets.length,
            size: definition.defaultSize
        };

        setLayouts(prev => prev.map(l => {
            if (l.id !== activeLayoutId) return l;
            return {
                ...l,
                widgets: [...l.widgets, newWidget]
            };
        }));
    }, [activeLayout, activeLayoutId]);

    const removeWidget = useCallback((widgetId: string) => {
        setLayouts(prev => prev.map(l => {
            if (l.id !== activeLayoutId) return l;
            return {
                ...l,
                widgets: l.widgets.filter(w => w.id !== widgetId)
            };
        }));
    }, [activeLayoutId]);

    const value = useMemo(() => ({
        layouts,
        activeLayout,
        setActiveLayout,
        updateWidget,
        toggleWidget,
        addWidget,
        removeWidget,
        reorderWidgets,
        resetLayout,
        saveLayout,
        isEditMode,
        setEditMode,
    }), [layouts, activeLayout, setActiveLayout, updateWidget, toggleWidget, addWidget, removeWidget, reorderWidgets, resetLayout, saveLayout, isEditMode]);

    return (
        <WidgetContext.Provider value={value}>
            {children}
        </WidgetContext.Provider>
    );
}

// =============================================================================
// HOOK
// =============================================================================

export function useWidgets() {
    const context = useContext(WidgetContext);
    if (context === undefined) {
        throw new Error("useWidgets must be used within a WidgetProvider");
    }
    return context;
}
