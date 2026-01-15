"use client";

import type { WidgetDefinition } from "@/types/widget";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { WidgetInfo } from "./WidgetRegistry";
import { WIDGET_CATALOG } from "./WidgetRegistry";

// Define Layout interface (compatible with react-grid-layout)
export interface LayoutItem {
    i: string;
    x: number;
    y: number;
    w: number;
    h: number;
    minW?: number;
    minH?: number;
    maxW?: number;
    maxH?: number;
    static?: boolean;
    // [ENTERPRISE] Type compatibility
    widget_id?: string;
}

interface DashboardState {
    isEditMode: boolean;
    toggleEditMode: () => void;
    layout: LayoutItem[];
    updateLayout: (newLayout: LayoutItem[]) => void;
    resetLayout: () => void;
    // [ENTERPRISE] New methods
    widgets: WidgetDefinition[];
    addWidget: (widgetId: string, size?: { w: number; h: number }) => void;
    removeWidget: (id: string) => void;
    saveLayout: () => void;
}

const DashboardContext = createContext<DashboardState | undefined>(undefined);

// Default Enterprise Layout (NOC View - State-First)
const DEFAULT_LAYOUT: LayoutItem[] = [
    // Row 0 - System Overview (State-First Enterprise Widget)
    { i: "overview-system", x: 0, y: 0, w: 12, h: 6, minW: 8, minH: 4 },
    // Row 6 - KPI Metrics (Live Data)
    { i: "kpi-sessions", x: 0, y: 6, w: 3, h: 2, minW: 2, minH: 2 },
    { i: "kpi-bandwidth", x: 3, y: 6, w: 3, h: 2, minW: 2, minH: 2 },
    { i: "kpi-hosts", x: 6, y: 6, w: 3, h: 2, minW: 2, minH: 2 },
    { i: "kpi-anomalies", x: 9, y: 6, w: 3, h: 2, minW: 2, minH: 2 },
    // Row 8 - Secondary KPIs
    { i: "kpi-auth", x: 0, y: 8, w: 3, h: 2, minW: 2, minH: 2 },
    { i: "kpi-devices", x: 3, y: 8, w: 3, h: 2, minW: 2, minH: 2 },
    // Row 10 - Charts
    { i: "chart-traffic", x: 0, y: 10, w: 8, h: 4, minW: 4, minH: 3 },
    { i: "list-alerts", x: 8, y: 10, w: 4, h: 4, minW: 3, minH: 3 },
];

const STORAGE_KEY = "cniap-dashboard-layout";

// Helper to load from storage (called once during state init)
const loadLayoutFromStorage = (): LayoutItem[] => {
    if (typeof window === "undefined") return DEFAULT_LAYOUT;
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            return JSON.parse(saved) as LayoutItem[];
        }
    } catch (e) {
        console.error("Failed to parse saved layout", e);
    }
    return DEFAULT_LAYOUT;
};

// Convert Catalog Item to Definition
const catalogToDefinition = (info: WidgetInfo): WidgetDefinition => ({
    id: info.id,
    title: info.name,
    description: info.description,
    type: info.id as WidgetDefinition['type'], // ID matches type registry key
    visual_config: {
        grid_w: info.defaultSize.w,
        grid_h: info.defaultSize.h
    },
    data_source: {
        type: 'internal_db',
        target: `/api/widgets/${info.id}`
    }
});

export const DashboardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    // 1. State: Edit Mode
    const [isEditMode, setIsEditMode] = useState(false);

    // 2. State: Layout
    const [layout, setLayout] = useState<LayoutItem[]>(loadLayoutFromStorage);

    // 3. Derived State: Active Widgets
    // Map active layout items to their definitions from the catalog
    const widgets = useMemo(() => {
        return layout.map(item => {
            const info = WIDGET_CATALOG.find(w => w.id === item.i);
            if (!info) return null;
            return catalogToDefinition(info);
        }).filter(Boolean) as WidgetDefinition[];
    }, [layout]);

    // Actions
    const toggleEditMode = useCallback(() => setIsEditMode((prev) => !prev), []);

    const updateLayout = useCallback((newLayout: LayoutItem[]) => {
        // Preserve any extra properties that RGL might drop if we aren't careful,
        // though RGL usually just sends x,y,w,h,i.
        setLayout(newLayout);
    }, []);

    const saveLayout = useCallback(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
    }, [layout]);

    const resetLayout = useCallback(() => {
        setLayout(DEFAULT_LAYOUT);
        localStorage.removeItem(STORAGE_KEY);
    }, []);

    // [ENTERPRISE] Add new widget to layout
    const addWidget = useCallback((widgetId: string, size?: { w: number; h: number }) => {
        // Find widget info from catalog
        const info = WIDGET_CATALOG.find(w => w.id === widgetId);
        const defaultSize = info?.defaultSize || { w: 3, h: 2 };
        const { w, h } = size || defaultSize;

        // Calculate next available position (simple: add to bottom)
        const maxY = layout.reduce((max, item) => Math.max(max, item.y + item.h), 0);

        const newItem: LayoutItem = {
            i: `${widgetId}-${Date.now()}`, // Unique ID
            x: 0,
            y: maxY,
            w,
            h,
            minW: 2,
            minH: 2,
            widget_id: widgetId
        };

        setLayout(prev => [...prev, newItem]);
    }, [layout]);

    const removeWidget = useCallback((id: string) => {
        setLayout(prev => prev.filter(item => item.i !== id));
    }, []);

    return (
        <DashboardContext.Provider
            value={{
                isEditMode,
                toggleEditMode,
                layout,
                updateLayout,
                resetLayout,
                widgets,
                addWidget,
                removeWidget,
                saveLayout
            }}
        >
            {children}
        </DashboardContext.Provider>
    );
};

export const useDashboard = () => {
    const context = useContext(DashboardContext);
    if (!context) {
        throw new Error("useDashboard must be used within a DashboardProvider");
    }
    return context;
};

