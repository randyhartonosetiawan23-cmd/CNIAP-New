"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { TieredBreadcrumbs } from "@/components/features/monitoring/TieredBreadcrumbs";
import { MonitoringFilter } from "@/components/features/monitoring/MonitoringFilter";
import { LayoutDashboard } from "lucide-react";

export default function DashboardPage() {
    return (
        <WidgetRegistryProvider>
            <PageContainer>
                <div className="flex flex-col gap-2 mb-8">
                    <TieredBreadcrumbs currentTier="global" />
                    <PageHeader 
                        title="NOC Intelligence"
                        subtitle="Centralized operational nervous system: Real-time telemetry and AI-driven orchestration."
                        icon={LayoutDashboard}
                    />
                </div>

                <MonitoringFilter 
                    granularity="day" 
                    onGranularityChange={() => {}} 
                    onRefresh={() => {}} 
                    className="mb-8"
                />

                <DashboardGrid />
            </PageContainer>
        </WidgetRegistryProvider>
    );
}
