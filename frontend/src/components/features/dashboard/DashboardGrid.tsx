"use client";

// react-grid-layout v2.x exports
import { Responsive as ResponsiveGridLayout, useContainerWidth } from "react-grid-layout";

import React from "react";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import type { LayoutItem } from "./DashboardContext";
import { useDashboard } from "./DashboardContext"; // Import LayoutItem
import { WidgetRenderer } from "./WidgetRegistry";

import { WidgetSkeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";

export const DashboardGrid = () => {
    // ... (existing hooks)
    const { layout, isEditMode: _isEditMode, updateLayout, widgets } = useDashboard();

    // [FIX] Initialize mounted state to avoid ReferenceError
    const [mounted, setMounted] = React.useState(false);

    React.useEffect(() => {
        setMounted(true);
    }, []);

    // [RGL] Responsive Width Hook
    const { width, containerRef } = useContainerWidth();

    // Helper: Determine which widget to render
    const renderWidget = (item: LayoutItem) => {
        // Find definition
        const definition = widgets.find(w => w.id === item.widget_id || w.id === item.i);

        return (
            <motion.div
                key={item.i}
                className="h-full"
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.4, delay: parseInt(item.i.split('-').pop() || '0') * 0.05 }}
            >
                <WidgetRenderer
                    id={definition?.id || item.widget_id || item.i}
                    definition={definition || {
                        id: item.i,
                        type: 'placeholder',
                        title: 'Unknown Widget',
                        description: 'Widget definition not found',
                        data_source: { type: 'static', target: '' },
                        visual_config: { grid_w: 2, grid_h: 2 }
                    }}
                    context={{
                        timeContext: { mode: 'REALTIME', range: { from: '', to: '' }, timezone: 'UTC' },
                        aggregation: 'avg',
                        scope: { type: 'global' }
                    }}
                />
            </motion.div>
        );
    };

    const handleLayoutChange = (newLayout: readonly LayoutItem[]) => {
        updateLayout([...newLayout]);
    };

    // [UX] Show Skeleton Grid while initializing
    if (!mounted) {
        return (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
                <WidgetSkeleton />
                <WidgetSkeleton />
                <WidgetSkeleton />
                <WidgetSkeleton />
            </div>
        );
    }

    return (
        <div ref={containerRef as React.RefObject<HTMLDivElement>} className="w-full min-h-125">
            <ResponsiveGridLayout
                className="layout"
                layouts={{ lg: layout }}
                breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
                cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
                rowHeight={100}
                width={width}
                onLayoutChange={handleLayoutChange}
                // isDraggable={isEditMode}
                // isResizable={isEditMode}
                margin={[16, 16]}
            >
                {layout.map((item) => renderWidget(item))}
            </ResponsiveGridLayout>

        </div >
    );
};
