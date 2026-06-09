"use client";


// useWidgetRegistry removed as it was unused
import type { WidgetConfig } from "@/types/widget";
import EngineStatsWidget from "@/components/features/monitoring/EngineStatsWidget";

interface RustWidgetProps {
    instanceId: string;
    config: WidgetConfig;
}

export function RustServicesAdapter(_props: RustWidgetProps) {
    // EngineStatsWidget currently renders a <Card>. 
    // Ideally we should refactor EngineStatsWidget to not render Card, 
    // but for now we can rely on it or clone/modify its behavior if needed.
    // However, DashboardGrid wraps this in WidgetContainer (which looks like a card).
    // Double card is ugly.

    // We will render a simplified view here or reuse logic.
    // Since we want "Real-time", re-implementing the fetch logic cleanly is safer 
    // than trying to hack the existing component's UI.
    // But to save time and ensure logic consistency, let's copy the logic from EngineStatsWidget
    // but render it tailored for the new WidgetContainer (which provides the header).

    // Actually, EngineStatsWidget has a lot of localized styling.
    // Let's import the component for now, but in the verification phase, 
    // if it looks double-carded, we will refactor EngineStatsWidget to accept a "wrapperless" prop.

    return (
        <div className="h-full overflow-hidden p-2">
            <EngineStatsWidget />
        </div>
    );
}
