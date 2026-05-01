"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";
import { PageContainer } from "@/components/ui/PageContainer";

export default function DashboardPage() {
    return (
        <WidgetRegistryProvider>
            <PageContainer>
                <DashboardGrid title="Operation Dashboard" />
            </PageContainer>
        </WidgetRegistryProvider>
    );
}
