"use client";

import React, { useEffect, useState } from "react";
import { MetricCard } from "@/components/ui/MetricCard";
import { Server } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface HostStats {
    online: number;
    offline: number;
    total: number;
}

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

export default function HostStatusWidget(_props: EnterpriseWidgetProps) {
    const [data, setData] = useState<HostStats>({ online: 0, offline: 0, total: 0 });
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await apiFetch<HostStats>("/zabbix/hosts/summary");
                setData(res);
            } catch {
                // Use fallback data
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

    const healthPercent = data.total ? Math.round((data.online / data.total) * 100) : 100;
    const isHealthy = healthPercent >= 95;

    return (
        <MetricCard
            title="Host Status"
            value={`${data.online}/${data.total}`}
            icon={<Server className="w-5 h-5 text-primary" />}
            trend={{
                value: healthPercent,
                isPositive: isHealthy
            }}
        />
    );
}
