"use client";

import { DashboardGrid } from "@/components/features/engine/DashboardGrid";
import { WidgetRegistryProvider } from "@/context/WidgetRegistryContext";

export default function DashboardPage() {
    return (
        <WidgetRegistryProvider>
            <div className="space-y-4">
                <DashboardGrid />
            </div>
        </WidgetRegistryProvider>
    );
}
