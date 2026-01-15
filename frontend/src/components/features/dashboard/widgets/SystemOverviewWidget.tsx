"use client";

/**
 * System Overview Widget (Enterprise State-First)
 *
 * Wraps DashboardSummaryWidget for the dashboard grid system
 * Shows operational context, not just metrics
 */

import { GlassCard } from "@/components/ui/GlassCard";
import { DashboardSummaryWidget } from "@/components/widgets/DashboardSummaryWidget";
import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";
import { useRouter } from "next/navigation";
import React from "react";

const SystemOverviewWidget: React.FC<EnterpriseWidgetProps> = () => {
    const router = useRouter();

    return (
        <GlassCard className="h-full overflow-auto custom-scrollbar p-0">
            <DashboardSummaryWidget
                className="border-0 bg-transparent"
                onNavigate={(path) => router.push(path)}
            />
        </GlassCard>
    );
};

export default SystemOverviewWidget;
