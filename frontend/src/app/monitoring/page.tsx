"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";
import { useEffect } from "react";
import { useLayout } from "@/context/LayoutContext";
import { useWidgetRegistry } from "@/context/WidgetRegistryContext";
import { PageContainer } from "@/components/ui/PageContainer";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";

/**
 * Dedicated NOC Engineering View
 * This page auto-forces Theater Mode and selects the Engineering tab
 */
function NOCController() {
    const { setTheaterMode, isTheaterMode } = useLayout();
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
    }, [dashboards, setTheaterMode, switchDashboard]);

    return (
        <PageContainer noPadding={isTheaterMode}>
            {!isTheaterMode && (
                <TieredBreadcrumbs currentTier="global" className="mb-4" />
            )}
            <DashboardGrid 
                title="Engineering Monitoring"
                subtitle="Critical infrastructure status and network performance monitoring."
            />
        </PageContainer>
    );
}

export default function MonitoringPage() {
    return (
        <WidgetRegistryProvider>
            <NOCController />
        </WidgetRegistryProvider>
    );
}
