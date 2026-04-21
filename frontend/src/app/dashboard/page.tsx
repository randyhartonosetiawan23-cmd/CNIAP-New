"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { LayoutDashboard } from "lucide-react";

export default function DashboardPage() {
    return (
        <WidgetRegistryProvider>
            <PageContainer>
                <PageHeader 
                    title="NOC Intelligence"
                    subtitle="Real-time operational dashboard with dynamic widget orchestration."
                    icon={LayoutDashboard}
                    breadcrumbs={[{ label: "Operations" }, { label: "Dashboard" }]}
                />
                <div className="mt-6">
                    <DashboardGrid />
                </div>
            </PageContainer>
        </WidgetRegistryProvider>
    );
}
