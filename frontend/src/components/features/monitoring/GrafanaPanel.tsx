"use client";

import { Card } from "@/components/ui/Card";
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react";
import { useState } from "react";

interface GrafanaPanelProps {
    /** Grafana server URL (e.g., https://grafana.example.com) */
    grafanaUrl: string;
    /** Dashboard UID from Grafana */
    dashboardUid: string;
    /** Panel ID to embed */
    panelId: number;
    /** Panel title for display */
    title: string;
    /** Time range (e.g., "now-1h", "now-24h") */
    from?: string;
    to?: string;
    /** Refresh interval in seconds (0 = no refresh) */
    refresh?: number;
    /** Theme (light/dark) */
    theme?: "light" | "dark";
    /** Height of the panel */
    height?: number;
    /** Optional org ID */
    orgId?: number;
    /** Optional variables as key-value pairs */
    variables?: Record<string, string>;
    /** Visual variant */
    variant?: 'standalone' | 'embedded';
}

/**
 * Grafana Panel Embed Component
 *
 * Embeds a Grafana panel via iframe with customizable options.
 * Works with external Grafana servers (not in Docker Compose).
 *
 * Requirements:
 * - Grafana must have "allow_embedding = true" in grafana.ini
 * - CORS must be configured if on different domain
 * - Panel must be shared or user must be authenticated
 *
 * @example
 * <GrafanaPanel
 *   grafanaUrl="https://grafana.campus.edu"
 *   dashboardUid="network-overview"
 *   panelId={2}
 *   title="Network Traffic"
 *   from="now-6h"
 *   refresh={30}
 * />
 */
export function GrafanaPanel({
    grafanaUrl,
    dashboardUid,
    panelId,
    title,
    from = "now-1h",
    to = "now",
    refresh = 0,
    theme = "dark",
    height = 300,
    orgId,
    variables = {},
    variant = 'standalone',
}: GrafanaPanelProps) {
    const [isLoading, setIsLoading] = useState(true);
    const [hasError, setHasError] = useState(false);
    const [key, setKey] = useState(0);

    // Build embed URL
    const buildEmbedUrl = () => {
        const params = new URLSearchParams({
            from,
            to,
            theme,
            panelId: panelId.toString(),
        });

        if (orgId) params.set("orgId", orgId.toString());
        if (refresh > 0) params.set("refresh", `${refresh}s`);

        // Add variables
        Object.entries(variables).forEach(([key, value]) => {
            params.set(`var-${key}`, value);
        });

        return `${grafanaUrl}/d-solo/${dashboardUid}?${params.toString()}`;
    };

    const handleRefresh = () => {
        setIsLoading(true);
        setHasError(false);
        setKey((k) => k + 1);
    };

    const openInGrafana = () => {
        const url = `${grafanaUrl}/d/${dashboardUid}?viewPanel=${panelId}&from=${from}&to=${to}`;
        window.open(url, "_blank");
    };

    const Wrapper = variant === 'embedded' ? 'div' : Card;

    return (
        <Wrapper className={variant === 'embedded' ? "overflow-hidden" : "overflow-hidden"}>
            {variant === 'standalone' && (
                <div
                    className="flex items-center justify-between px-4 py-3"
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                >
                    <h3
                        className="text-sm font-semibold flex items-center gap-2"
                        style={{ color: "var(--color-foreground)" }}
                    >
                        <span
                            className="w-2 h-2 rounded-full"
                            style={{
                                backgroundColor: hasError
                                    ? "var(--color-destructive)"
                                    : "var(--color-success)",
                            }}
                        />
                        {title}
                        <span
                            className="text-xs px-1.5 py-0.5 rounded"
                            style={{
                                backgroundColor: "var(--color-background-secondary)",
                                color: "var(--color-foreground-muted)",
                            }}
                        >
                            Grafana
                        </span>
                    </h3>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleRefresh}
                            className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                            title="Refresh"
                        >
                            <RefreshCw
                                className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
                                style={{ color: "var(--color-foreground-muted)" }}
                            />
                        </button>
                        <button
                            onClick={openInGrafana}
                            className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                            title="Open in Grafana"
                        >
                            <ExternalLink
                                className="w-4 h-4"
                                style={{ color: "var(--color-foreground-muted)" }}
                            />
                        </button>
                    </div>
                </div>
            )}

            <div className="relative" style={{ height }}>
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-background)]">
                        <RefreshCw
                            className="w-6 h-6 animate-spin"
                            style={{ color: "var(--color-primary)" }}
                        />
                    </div>
                )}

                {hasError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--color-background)]">
                        <AlertTriangle
                            className="w-8 h-8"
                            style={{ color: "var(--color-warning)" }}
                        />
                        <p
                            className="text-sm"
                            style={{ color: "var(--color-foreground-muted)" }}
                        >
                            Failed to load Grafana panel
                        </p>
                        <button
                            onClick={handleRefresh}
                            className="text-xs px-3 py-1 rounded-lg"
                            style={{
                                backgroundColor: "var(--color-primary)",
                                color: "white",
                            }}
                        >
                            Retry
                        </button>
                    </div>
                )}

                <iframe
                    key={key}
                    src={buildEmbedUrl()}
                    width="100%"
                    height={height}
                    frameBorder="0"
                    onLoad={() => setIsLoading(false)}
                    onError={() => {
                        setIsLoading(false);
                        setHasError(true);
                    }}
                    style={{
                        opacity: isLoading || hasError ? 0 : 1,
                        transition: "opacity 0.3s ease",
                    }}
                    allow="fullscreen"
                />
            </div>
        </Wrapper>
    );
}

/**
 * Grafana Dashboard Grid
 *
 * Displays multiple Grafana panels in a responsive grid.
 */
interface GrafanaDashboardProps {
    grafanaUrl: string;
    panels: Array<{
        dashboardUid: string;
        panelId: number;
        title: string;
        span?: 1 | 2 | 3; // Grid column span
    }>;
    from?: string;
    to?: string;
    refresh?: number;
}

export function GrafanaDashboard({
    grafanaUrl,
    panels,
    from = "now-1h",
    to = "now",
    refresh = 30,
}: GrafanaDashboardProps) {
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {panels.map((panel, idx) => (
                <div
                    key={idx}
                    className={
                        panel.span === 3
                            ? "lg:col-span-3"
                            : panel.span === 2
                                ? "lg:col-span-2"
                                : ""
                    }
                >
                    <GrafanaPanel
                        grafanaUrl={grafanaUrl}
                        dashboardUid={panel.dashboardUid}
                        panelId={panel.panelId}
                        title={panel.title}
                        from={from}
                        to={to}
                        refresh={refresh}
                    />
                </div>
            ))}
        </div>
    );
}

export default GrafanaPanel;
