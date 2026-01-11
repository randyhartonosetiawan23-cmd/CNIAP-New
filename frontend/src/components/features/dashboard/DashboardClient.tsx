"use client";

import React, { useState } from "react";
import { DashboardProvider, useDashboard } from "./DashboardContext";
import { DashboardGrid } from "./DashboardGrid";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { GlassButton } from "@/components/ui/GlassButton";
import { Settings2, Save, RotateCcw, Plus } from "lucide-react";
import { useDrillDown } from "@/hooks/useDrillDown"; // [ENTERPRISE]
import { DashboardBreadcrumbs } from "@/components/dashboard/core/DashboardBreadcrumbs"; // [ENTERPRISE]
import { WidgetSelector } from "@/components/widgets/WidgetSelector";
import type { WidgetConfig } from "@/components/widgets/WidgetSelector";
import { useTimeRange } from "@/context/TimeRangeContext";
import { useEffect } from "react";

// Re-export context for child widgets
export const DrillDownContext = React.createContext<ReturnType<typeof useDrillDown> | null>(null);

const DashboardControls = () => {
    const { isEditMode, toggleEditMode, resetLayout, addWidget, saveLayout } = useDashboard();
    const [showWidgetPicker, setShowWidgetPicker] = useState(false);

    const handleAddWidget = (config: WidgetConfig) => {
        addWidget(config.id, config.defaultSize);
    };

    const handleToggleEdit = () => {
        if (isEditMode) {
            saveLayout(); // Save when exiting edit mode
        }
        toggleEditMode();
    };

    return (
        <>
            <div className="flex items-center gap-2">
                {isEditMode && (
                    <>
                        <GlassButton
                            variant="primary"
                            size="sm"
                            onClick={() => setShowWidgetPicker(true)}
                            className="animate-fade-in"
                        >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Widget
                        </GlassButton>
                        <GlassButton variant="outline" size="sm" onClick={resetLayout} className="animate-fade-in">
                            <RotateCcw className="w-4 h-4 mr-2" />
                            Reset
                        </GlassButton>
                    </>
                )}
                <GlassButton
                    variant={isEditMode ? "primary" : "secondary"}
                    size="sm"
                    onClick={handleToggleEdit}
                    className={isEditMode ? "animate-pulse-subtle" : ""}
                >
                    {isEditMode ? (
                        <>
                            <Save className="w-4 h-4 mr-2" />
                            Save
                        </>
                    ) : (
                        <>
                            <Settings2 className="w-4 h-4 mr-2" />
                            Customize
                        </>
                    )}
                </GlassButton>
            </div>

            {/* Widget Selector Modal */}
            <WidgetSelector
                isOpen={showWidgetPicker}
                onClose={() => setShowWidgetPicker(false)}
                onSelect={handleAddWidget}
            />
        </>
    );
};

export const DashboardClient = () => {
    // [ENTERPRISE] Global Drill Down State
    // Default to 'global' scope and '24h' time preset
    const drillDown = useDrillDown({ type: 'global', label: 'Global' }, '24h');
    const {
        breadcrumbs,
        scope,
        reset,
        setTimePreset: _setTimePreset,
        setTimeRange
    } = drillDown;

    // [SYNC] Sync global time context to drilldown
    const { timeRange, customRange } = useTimeRange();

    useEffect(() => {
        if (timeRange === 'custom' && customRange.start && customRange.end) {
            setTimeRange(customRange.start.toISOString(), customRange.end.toISOString());
        } else if (timeRange !== 'custom') {
            _setTimePreset(timeRange);
        }
    }, [timeRange, customRange, setTimeRange, _setTimePreset]);

    // Breadcrumb navigation handler
    const handleNavigate = (index: number) => {
        if (index === -1) {
            reset();
        } else {
            // Simplified reset for now
            reset();
        }
    };

    return (
        <DrillDownContext.Provider value={drillDown}>
            <DashboardProvider>
                <PageContainer fullWidth className="max-w-[1600px]">

                    {/* [ENTERPRISE] Dynamic Header with Breadcrumbs & Time Picker */}
                    <div className="mb-6">
                        <PageHeader
                            title={scope.label || "Overview"}
                            description={`Real-time network intelligence for ${scope.type} scope.`}
                            actions={
                                <div className="flex items-center gap-4">
                                    <DashboardControls />
                                </div>
                            }
                        />
                        <DashboardBreadcrumbs
                            path={breadcrumbs.length > 0 ? breadcrumbs : [scope]}
                            onNavigate={handleNavigate}
                        />
                    </div>

                    <div className="min-h-[600px] relative">
                        {/* Grid Component will consume DrillDownContext internally */}
                        <DashboardGrid />
                    </div>

                </PageContainer>
            </DashboardProvider>
        </DrillDownContext.Provider >
    );
};

