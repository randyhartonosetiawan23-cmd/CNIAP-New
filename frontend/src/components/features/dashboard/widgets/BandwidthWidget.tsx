"use client";

import React, { useEffect, useState } from "react";
import { MetricCard } from "@/components/ui/MetricCard";
import { Activity } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface BandwidthStats {
    total_gb: number;
    peak_mbps: number;
    change_percent: number;
}

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

export default function BandwidthWidget(_props: EnterpriseWidgetProps) {
    const [data, setData] = useState<BandwidthStats>({ total_gb: 0, peak_mbps: 0, change_percent: 0 });
    const [isLoading, setIsLoading] = useState(true);

    const [error, setError] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setError(false);
                const res = await apiFetch<{ data: { today: BandwidthStats } }>("/metrics/summary");
                if (res?.data?.today) {
                    setData(res.data.today);
                } else {
                    throw new Error("Invalid data format");
                }
            } catch (err) {
                console.error("Bandwidth widget error:", err);
                setError(true);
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

    const formattedValue = data.total_gb >= 1000
        ? `${(data.total_gb / 1000).toFixed(1)} TB`
        : `${data.total_gb.toFixed(1)} GB`;

    return (
        <MetricCard
            title="Today's Bandwidth"
            value={error ? "Offline" : formattedValue}
            icon={<Activity className={`w-5 h-5 ${error ? "text-danger" : "text-primary"}`} />}
            trend={{
                value: Math.abs(data.change_percent),
                isPositive: data.change_percent >= 0
            }}
        />
    );
}
