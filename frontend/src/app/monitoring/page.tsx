"use client";

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Retain a semantic route heading while monitoring theater mode hides visual chrome.
// REASON  : DashboardGrid suppresses its PageHeader in theater mode, leaving the page without an h1.
// IMPACT  : Monitoring document semantics only; dashboard layout and theater behavior are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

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
 {isTheaterMode && <h1 className="sr-only">Engineering Monitoring</h1>}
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
