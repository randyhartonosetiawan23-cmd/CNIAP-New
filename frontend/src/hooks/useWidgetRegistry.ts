"use client";

import { useEffect, useState } from "react";
import type { WidgetDefinition, DashboardLayoutItem } from "@/types/widget";



export function useWidgetRegistry() {
    const [widgets, setWidgets] = useState<Record<string, WidgetDefinition>>({});
    const [layout, setLayout] = useState<DashboardLayoutItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Fetch Registry and Defaults in parallel
        async function init() {
            try {
                setLoading(true);
                const [registryRes, defaultsRes] = await Promise.all([
                    fetch('/api/v1/widgets/registry'),
                    fetch('/api/v1/widgets/defaults')
                ]);

                if (registryRes.ok && defaultsRes.ok) {
                    const registryList = await registryRes.json();
                    const defaultLayout = await defaultsRes.json();

                    const registryMap = registryList.reduce((acc: Record<string, WidgetDefinition>, w: WidgetDefinition) => {
                        acc[w.id] = w;
                        return acc;
                    }, {} as Record<string, WidgetDefinition>);

                    setWidgets(registryMap);
                    setLayout(defaultLayout);
                } else {
                    console.error("Failed to load widget registry");
                    // Fallback??
                }
            } catch (err) {
                console.error("Error initializing dashboard:", err);
            } finally {
                setLoading(false);
            }
        }

        init();
    }, []);

    return { widgets, layout, loading, setLayout };
}
