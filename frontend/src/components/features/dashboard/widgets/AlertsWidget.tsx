"use client";

import React from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AlertTriangle, Info, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

import { apiFetch } from "@/utils/api";
import { formatDistanceToNow } from "date-fns";

interface Alert {
    id: number;
    type: "danger" | "warning" | "info";
    message: string;
    time: string;
    icon: LucideIcon;
}

interface ApiAlert {
    id: number;
    severity: string;
    title: string;
    triggered_at: string;
}

const SEVERITY_MAP: Record<string, "danger" | "warning" | "info"> = {
    'Disaster': 'danger',
    'High': 'danger',
    'Average': 'warning',
    'Warning': 'warning',
    'Information': 'info'
};

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

const AlertsWidget = (_props: EnterpriseWidgetProps) => {
    const [alerts, setAlerts] = React.useState<Alert[]>([]);
    const [, setLoading] = React.useState(true);
    const [count, setCount] = React.useState(0);

    const fetchAlerts = React.useCallback(async () => {
        try {
            const res = await apiFetch<ApiAlert[]>('/monitoring/alerts/active?limit=20');
            // Defensive check: ensure res is an array
            const raw = Array.isArray(res) ? res : [];
            const mapped: Alert[] = raw.map((a: ApiAlert) => ({
                id: a.id,
                type: SEVERITY_MAP[a.severity] || 'info',
                message: a.title,
                time: formatDistanceToNow(new Date(a.triggered_at), { addSuffix: true }),
                icon: a.severity === 'Disaster' || a.severity === 'High' ? XCircle :
                    a.severity === 'Average' || a.severity === 'Warning' ? AlertTriangle : Info
            }));
            setAlerts(mapped);
            setCount(res.length);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, []);

    React.useEffect(() => {
        fetchAlerts();
        const interval = setInterval(fetchAlerts, 60000);
        return () => clearInterval(interval);
    }, [fetchAlerts]);

    return (
        <GlassCard className="h-full w-full flex flex-col p-0 overflow-hidden">
            <div className="p-4 border-b border-border bg-surface-highlight/20 flex justify-between items-center">
                <h3 className="text-lg font-semibold text-foreground">Active Alerts</h3>
                {count > 0 && <StatusBadge status="warning" label={`${count} Active`} size="sm" pulse />}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
                {alerts.map((alert) => (
                    <div
                        key={alert.id}
                        className={cn(
                            "flex items-start gap-3 p-3 rounded-lg border transition-colors hover:bg-surface-highlight/30 cursor-pointer group",
                            alert.type === "danger" && "border-danger/10 bg-danger/5",
                            alert.type === "warning" && "border-warning/10 bg-warning/5",
                            alert.type === "info" && "border-info/10 bg-info/5",
                        )}
                    >
                        <div className={cn(
                            "mt-0.5 p-1 rounded-md",
                            alert.type === "danger" && "text-danger bg-danger/10",
                            alert.type === "warning" && "text-warning bg-warning/10",
                            alert.type === "info" && "text-info bg-info/10",
                        )}>
                            <alert.icon size={16} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                                {alert.message}
                            </p>
                            <p className="text-xs text-foreground-muted mt-0.5">
                                {alert.time}
                            </p>
                        </div>
                    </div>
                ))}
            </div>

            <div className="p-2 border-t border-border bg-surface/50 text-center">
                <button className="text-xs font-medium text-primary hover:underline">
                    View All Alerts
                </button>
            </div>
        </GlassCard>
    );
};

export default AlertsWidget;
