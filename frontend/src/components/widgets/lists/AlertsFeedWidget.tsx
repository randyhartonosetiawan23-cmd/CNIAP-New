/**
 * Alerts Feed Widget - CNIAP v2
 * 
 * Real-time alert stream with severity indicators,
 * auto-scroll, and interactive actions.
 */

"use client";

import React, { useState, useEffect, useRef } from "react";
import { 
    AlertTriangle, 
    AlertCircle, 
    Info, 
    CheckCircle2, 
    Bell,
    Clock,
    ExternalLink,
    Filter,
    Volume2,
    VolumeX
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { BaseWidget } from "@/components/widgets/base/BaseWidget";
import type { BaseWidgetProps } from "@/types/widget-base";
import { motion, AnimatePresence } from "framer-motion";
import { formatDistanceToNow } from "date-fns";

interface Alert {
    id: string;
    severity: "critical" | "warning" | "info" | "ok";
    title: string;
    description: string;
    source: string;
    timestamp: string;
    acknowledged: boolean;
    link?: string;
}

interface AlertsResponse {
    alerts: Alert[];
    total_count: number;
    critical_count: number;
    warning_count: number;
}

const severityConfig = {
    critical: {
        icon: AlertCircle,
        color: "text-destructive",
        bgColor: "bg-destructive/10",
        borderColor: "border-destructive/30",
        pulseColor: "bg-destructive",
        label: "Critical",
    },
    warning: {
        icon: AlertTriangle,
        color: "text-warning",
        bgColor: "bg-warning/10",
        borderColor: "border-warning/30",
        pulseColor: "bg-warning",
        label: "Warning",
    },
    info: {
        icon: Info,
        color: "text-info",
        bgColor: "bg-info/10",
        borderColor: "border-info/30",
        pulseColor: "bg-info",
        label: "Info",
    },
    ok: {
        icon: CheckCircle2,
        color: "text-success",
        bgColor: "bg-success/10",
        borderColor: "border-success/30",
        pulseColor: "bg-success",
        label: "Resolved",
    },
};

// Single Alert Item
function AlertItem({ alert, isNew }: { alert: Alert; isNew: boolean }) {
    const config = severityConfig[alert.severity];
    const Icon = config.icon;
    const timeAgo = formatDistanceToNow(new Date(alert.timestamp), { addSuffix: true });

    return (
        <motion.div
            initial={isNew ? { opacity: 0, x: -20, scale: 0.95 } : false}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            className={cn(
                "group relative flex items-start gap-3 p-3 rounded-lg border transition-all duration-300",
                "hover:bg-[rgba(255,255,255,0.05)] cursor-pointer",
                config.bgColor,
                config.borderColor,
                alert.acknowledged && "opacity-[0.6]"
            )}
        >
            {/* Severity Icon with Pulse */}
            <div className="relative flex-shrink-0 mt-0.5">
                <Icon className={cn("w-4 h-4", config.color)} />
                {alert.severity === "critical" && !alert.acknowledged && (
                    <span className={cn(
                        "absolute -top-1 -right-1 w-2 h-2 rounded-full animate-ping",
                        config.pulseColor
                    )} />
                )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm font-bold text-foreground truncate">{alert.title}</span>
                    {isNew && (
                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase bg-[rgba(6,182,212,0.2)] text-primary rounded-full">
                            New
                        </span>
                    )}
                </div>
                <p className="text-xs text-muted-foreground line-clamp-1">{alert.description}</p>
                <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[10px] text-muted-foreground/70 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {timeAgo}
                    </span>
                    <span className="text-[10px] text-muted-foreground/50 uppercase tracking-wide">
                        {alert.source}
                    </span>
                </div>
            </div>

            {/* Action Link */}
            {alert.link && (
                <button className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 hover:bg-[rgba(255,255,255,0.1)] rounded">
                    <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
            )}
        </motion.div>
    );
}

// Filter Button
function FilterButton({ 
    active, 
    onClick, 
    count, 
    color, 
    label 
}: { 
    active: boolean; 
    onClick: () => void; 
    count: number; 
    color: string; 
    label: string;
}) {
    return (
        <button
            onClick={onClick}
            className={cn(
                "flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-bold uppercase transition-all",
                active 
                    ? `${color} shadow-lg` 
                    : "text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.05)]"
            )}
        >
            <span>{label}</span>
            <span className={cn(
                "px-1.5 py-0.5 rounded-full text-[9px]",
                active ? "bg-[rgba(255,255,255,0.2)]" : "bg-[rgba(255,255,255,0.1)]"
            )}>
                {count}
            </span>
        </button>
    );
}

export function AlertsFeedWidget(props: BaseWidgetProps) {
    const [filter, setFilter] = useState<"all" | "critical" | "warning">("all");
    const [soundEnabled, setSoundEnabled] = useState(false);
    const [newAlertIds, setNewAlertIds] = useState<Set<string>>(new Set());
    const prevAlertsRef = useRef<string[]>([]);
    const scrollRef = useRef<HTMLDivElement>(null);

    const { data, state, refresh } = useWidgetData<AlertsResponse>({
        fetchFn: () => apiFetch<AlertsResponse>("/dashboard/data/alerts-feed"),
        refreshInterval: props.config?.refreshInterval || 10,
        queryKey: ["alerts-feed", props.id],
    });

    // Track new alerts — cleanup timer to prevent memory leaks on unmount
    useEffect(() => {
        if (!data?.alerts) return;

        const currentIds = data.alerts.map(a => a.id);
        const newIds = currentIds.filter(id => !prevAlertsRef.current.includes(id));
        prevAlertsRef.current = currentIds;

        if (newIds.length === 0) return;

        setNewAlertIds(prev => new Set([...prev, ...newIds]));

        // Auto-clear "new" badge after 10 seconds
        const timer = window.setTimeout(() => {
            setNewAlertIds(prev => {
                const updated = new Set(prev);
                newIds.forEach(id => updated.delete(id));
                return updated;
            });
        }, 10_000);

        return () => window.clearTimeout(timer);
    }, [data?.alerts]);

    // Filter alerts - simplified to avoid React Compiler memoization issues
    const alerts = data?.alerts || [];
    const filteredAlerts = filter === "all" 
        ? alerts 
        : alerts.filter(a => a.severity === filter);

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "Alert Feed"}
            state={state}
            onRefresh={refresh}
            contentClassName="p-0"
            action={
                <button
                    onClick={() => setSoundEnabled(!soundEnabled)}
                    className={cn(
                        "p-1.5 rounded transition-all",
                        soundEnabled 
                            ? "text-primary bg-[rgba(6,182,212,0.1)]" 
                            : "text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.05)]"
                    )}
                >
                    {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
            }
        >
            <div className="flex flex-col h-full">
                {/* Header Stats */}
                <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.05)] flex items-center justify-between bg-white/[0.02]">
                    <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                            {data?.total_count || 0} Active Alerts
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Filter className="w-3.5 h-3.5 text-muted-foreground mr-1" />
                        <FilterButton
                            active={filter === "all"}
                            onClick={() => setFilter("all")}
                            count={data?.total_count || 0}
                            color="text-white bg-[rgba(255,255,255,0.1)]"
                            label="All"
                        />
                        <FilterButton
                            active={filter === "critical"}
                            onClick={() => setFilter("critical")}
                            count={data?.critical_count || 0}
                            color="text-destructive bg-destructive/20"
                            label="Critical"
                        />
                        <FilterButton
                            active={filter === "warning"}
                            onClick={() => setFilter("warning")}
                            count={data?.warning_count || 0}
                            color="text-warning bg-warning/20"
                            label="Warning"
                        />
                    </div>
                </div>

                {/* Alerts List */}
                <div 
                    ref={scrollRef}
                    className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar"
                >
                    <AnimatePresence mode="popLayout">
                        {filteredAlerts.length > 0 ? (
                            filteredAlerts.map((alert) => (
                                <AlertItem 
                                    key={alert.id} 
                                    alert={alert}
                                    isNew={newAlertIds.has(alert.id)}
                                />
                            ))
                        ) : (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex flex-col items-center justify-center h-full text-muted-foreground py-10"
                            >
                                <CheckCircle2 className="w-10 h-10 mb-3 text-success/50" />
                                <span className="text-sm font-medium">All Clear</span>
                                <span className="text-xs text-muted-foreground/70">No active alerts</span>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </BaseWidget>
    );
}

export default AlertsFeedWidget;
