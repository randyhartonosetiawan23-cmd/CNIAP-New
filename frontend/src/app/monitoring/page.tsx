"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";
import { useEffect } from "react";
import { useLayout } from "@/context/LayoutContext";
import { useWidgetRegistry } from "@/context/WidgetRegistryContext";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Monitor, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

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
                <PageHeader 
                    title="Engineering Monitoring"
                    subtitle="Critical infrastructure status and network performance monitoring."
                    icon={Monitor}
                    breadcrumbs={[{ label: "Operations" }, { label: "Monitoring" }]}
                    actions={
                        <Button variant="outline" size="sm" onClick={() => setTheaterMode(true)}>
                            <Maximize2 className="w-4 h-4 mr-2" /> Theater Mode
                        </Button>
                    }
                />
            )}
            <div className={isTheaterMode ? "" : "mt-6"}>
                <DashboardGrid />
            </div>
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
