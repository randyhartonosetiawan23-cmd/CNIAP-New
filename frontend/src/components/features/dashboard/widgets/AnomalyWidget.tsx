"use client";

import React, { useEffect, useState } from "react";
import { MetricCard } from "@/components/ui/MetricCard";
import { ShieldAlert, AlertTriangle, AlertCircle, Info } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface AnomalyTrafficItem {
    username: string;
    type: string;
    severity: string;
    z_score: number;
    current_bytes: number;
    baseline_mean: number;
    baseline_std_dev: number;
    timestamp: string;
}

interface AnomalyDeviceItem {
    device_id: number;
    device_name: string;
    device_ip: string | null;
    type: string;
    severity: string;
    z_score_download: number;
    z_score_upload: number;
}

interface AnomalyStats {
    total: number;
    traffic_anomalies: number;
    device_anomalies: number;
    traffic: AnomalyTrafficItem[];
    devices: AnomalyDeviceItem[];
}

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

// Severity Color Helper
const getSeverityStyles = (severity: string): { bg: string; text: string; icon: React.ReactNode } => {
    switch (severity.toLowerCase()) {
        case 'high':
            return {
                bg: 'bg-red-500/20 border-l-2 border-red-500',
                text: 'text-red-400',
                icon: <AlertCircle className="w-3 h-3 text-red-400" />
            };
        case 'medium':
            return {
                bg: 'bg-amber-500/20 border-l-2 border-amber-500',
                text: 'text-amber-400',
                icon: <AlertTriangle className="w-3 h-3 text-amber-400" />
            };
        case 'low':
        default:
            return {
                bg: 'bg-blue-500/10 border-l-2 border-blue-400',
                text: 'text-blue-400',
                icon: <Info className="w-3 h-3 text-blue-400" />
            };
    }
};

export default function AnomalyWidget(_props: EnterpriseWidgetProps) {
    const [data, setData] = useState<AnomalyStats>({ total: 0, traffic_anomalies: 0, device_anomalies: 0, traffic: [], devices: [] });
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await apiFetch<{ data: AnomalyStats }>("/analytics/anomaly/summary");
                // Defensive null check - use default values if API returns undefined
                if (res?.data) {
                    setData({
                        total: res.data.total ?? 0,
                        traffic_anomalies: res.data.traffic_anomalies ?? 0,
                        device_anomalies: res.data.device_anomalies ?? 0,
                        traffic: res.data.traffic ?? [],
                        devices: res.data.devices ?? [],
                    });
                }
            } catch {
                // Use fallback data (keep defaults)
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
        const interval = setInterval(fetchData, 60000);
        return () => clearInterval(interval);
    }, []);

    if (isLoading) {
        return (
            <div className="h-full w-full bg-surface/50 animate-pulse rounded-xl" />
        );
    }

    const hasAnomalies = data.total > 0;
    const highCount = [...data.traffic, ...data.devices].filter(a => a.severity.toLowerCase() === 'high').length;

    return (
        <div className="h-full flex flex-col">
            <MetricCard
                title="AI Anomalies"
                value={data.total.toString()}
                icon={<ShieldAlert className={`w-5 h-5 ${highCount > 0 ? "text-red-400" : hasAnomalies ? "text-warning" : "text-success"}`} />}
                trend={{
                    value: data.total,
                    isPositive: !hasAnomalies
                }}
                className="flex-shrink-0"
            />

            {hasAnomalies && (
                <div className="flex-1 overflow-y-auto mt-2 px-1 custom-scrollbar">
                    <div className="space-y-2">
                        {/* Traffic Anomalies */}
                        {data.traffic.length > 0 && (
                            <div className="space-y-1">
                                <h4 className="text-xs font-semibold text-foreground-muted uppercase tracking-wider flex items-center gap-1">
                                    <span>Traffic Spikes</span>
                                    <span className="text-[10px] bg-primary/20 px-1 rounded">{data.traffic.length}</span>
                                </h4>
                                {data.traffic.map((a: AnomalyTrafficItem, i: number) => {
                                    const styles = getSeverityStyles(a.severity);
                                    return (
                                        <div key={i} className={`${styles.bg} p-2 rounded text-xs flex justify-between items-center gap-2`}>
                                            <div className="flex items-center gap-1 min-w-0">
                                                {styles.icon}
                                                <span className="font-medium truncate">{a.username}</span>
                                            </div>
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <span className={`font-mono ${styles.text} text-[10px] uppercase`}>{a.severity}</span>
                                                <span className="text-foreground-muted font-mono">Z:{a.z_score.toFixed(1)}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        {/* Device Anomalies */}
                        {data.devices.length > 0 && (
                            <div className="space-y-1 mt-2">
                                <h4 className="text-xs font-semibold text-foreground-muted uppercase tracking-wider flex items-center gap-1">
                                    <span>Device Alerts</span>
                                    <span className="text-[10px] bg-primary/20 px-1 rounded">{data.devices.length}</span>
                                </h4>
                                {data.devices.map((a: AnomalyDeviceItem, i: number) => {
                                    const styles = getSeverityStyles(a.severity);
                                    return (
                                        <div key={i} className={`${styles.bg} p-2 rounded text-xs flex justify-between items-center gap-2`}>
                                            <div className="flex items-center gap-1 min-w-0">
                                                {styles.icon}
                                                <span className="font-medium truncate">{a.device_name}</span>
                                            </div>
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                <span className={`font-mono ${styles.text} text-[10px] uppercase`}>{a.severity}</span>
                                                <span className="text-foreground-muted font-mono">↓{a.z_score_download.toFixed(1)}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

