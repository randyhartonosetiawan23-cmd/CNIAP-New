"use client";

import React, { useEffect, useState } from "react";
import { MetricCard } from "@/components/ui/MetricCard";
import { Wifi } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface SessionCounts {
    active_sessions: number;
    today_sessions: number;
    unique_users_today: number;
}

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

export default function SessionWidget(_props: EnterpriseWidgetProps) {
    const [data, setData] = useState<SessionCounts>({
        active_sessions: 0,
        today_sessions: 0,
        unique_users_today: 0
    });
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // Correct endpoint matched with backend/app/domains/radius/router.py
                const res = await apiFetch<SessionCounts>("/radius/sessions/count");
                setData(res);
            } catch (err) {
                console.error("Failed to fetch session counts:", err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
        const interval = setInterval(fetchData, 30000); // 30s refresh
        return () => clearInterval(interval);
    }, []);

    if (isLoading) {
        return (
            <div className="h-full w-full bg-surface/50 animate-pulse rounded-xl" />
        );
    }

    return (
        <MetricCard
            title="Active Sessions"
            value={data.active_sessions.toLocaleString()}
            icon={<Wifi className="w-5 h-5 text-primary" />}
            trend={{
                value: data.unique_users_today,
                label: "users today",
                isPositive: true
            }}
        />
    );
}
