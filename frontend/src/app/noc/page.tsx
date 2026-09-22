// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import { AlertTicker } from '@/components/features/noc/AlertTicker';
import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider, useWidgetRegistry } from "@/context/WidgetRegistryContext";
import { useEffect } from "react";
import { Clock } from '@/lib/icons';

/**
 * [NOC] Dashboard Controller
 * Enforces the NOC Overview dashboard and manages view states
 */
function NOCDashboardController() {
 const { dashboards, switchDashboard } = useWidgetRegistry();

 useEffect(() => {
 // Auto-switch to NOC dashboard if not already there
 const timer = setTimeout(() => {
 const nocDash = dashboards.find(d => d.id === 'ops-noc');
 if (nocDash) {
 switchDashboard(nocDash.id);
 }
 }, 0);
 return () => clearTimeout(timer);
 }, [dashboards, switchDashboard]);

 return (
 <div className="space-y-4">
 <DashboardGrid 
 title="Network Operations Center" 
 subtitle="Unified monitoring • Zabbix, RADIUS, AI-ML Integrated" 
 />
 
 {/* Footer: Last Update info preserved from legacy */}
 <div className="flex justify-end items-center text-[10px] text-[rgba(107,114,128,0.5)] px-6 pb-4">
 <Clock className="w-3 h-3 mr-1" />
 Unified Intelligence Feed • Auto-refresh active • {new Date().toLocaleDateString()}
 </div>
 </div>
 );
}

export default function NOCPage() {
 return (
 <WidgetRegistryProvider>
 <div className="min-h-screen bg-background pb-20">
 {/* Alert Ticker - Always Visible */}
 <AlertTicker className="sticky top-0 z-30" />
 
 <NOCDashboardController />
 </div>
 </WidgetRegistryProvider>
 );
}
