"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";
import { useEffect } from "react";
import { useLayout } from "@/context/LayoutContext";
import { useWidgetRegistry } from "@/context/WidgetRegistryContext";

/**
 * Dedicated NOC Engineering View
 * This page auto-forces Theater Mode and selects the Engineering tab
 */
function NOCController() {
    const { setTheaterMode } = useLayout();
    const { switchDashboard, dashboards } = useWidgetRegistry();

    useEffect(() => {
        // Enforce theater mode on mount
        setTheaterMode(true);

        // Auto-switch to engineering tab if it exists
        const engTab = dashboards.find(d => d.id === 'ops-engineering');
        if (engTab) {
            switchDashboard(engTab.id);
        }

        // Cleanup: Exit theater mode when leaving this view
        return () => {
            setTheaterMode(false);
        };
    }, [dashboards, setTheaterMode, switchDashboard]); // Run only once on mount/unmount, with proper dependencies

    return <DashboardGrid />;
}

export default function MonitoringPage() {
    return (
        <WidgetRegistryProvider>
            <div className="space-y-4">
                <NOCController />
            </div>
        </WidgetRegistryProvider>
    );
}
