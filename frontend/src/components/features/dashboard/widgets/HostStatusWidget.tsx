"use client";
import React, { useEffect, useState, useRef } from "react";
import { Server } from "lucide-react";
import { apiFetch } from "@/utils/api";
import type { EnterpriseWidgetProps, OperationalState } from "@/types/widget-enterprise";
import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";

interface HostStats {
    total: number;
    online: number;
    offline: number;
    availability: number;
}

interface ProblemsStats {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
}

interface DashboardSummary {
    hosts: HostStats;
    problems: ProblemsStats;
}

export default function HostStatusWidget({ definition, context: _context, onInteraction: _onInteraction }: EnterpriseWidgetProps) {
    const [data, setData] = useState<HostStats>({ online: 0, offline: 0, total: 0, availability: 0 });
    const [state, setState] = useState<OperationalState>('LOADING');
    const [lastUpdated, setLastUpdated] = useState<Date | undefined>(undefined);
    const isMounted = useRef(true);

    const fetchData = React.useCallback(async () => {
        try {
            // [ZABBIX] Use consolidated dashboard endpoint
            const res = await apiFetch<DashboardSummary>("/zabbix/dashboard");
            if (!isMounted.current) return;
            if (res && res.hosts) {
                setData(res.hosts);
                setLastUpdated(new Date());
                setState('IDLE');
            } else {
                setState('ERROR');
            }
        } catch (err) {
            console.error("Failed to fetch host status:", err);
            if (isMounted.current) setState('ERROR');
        }
    }, []);

    useEffect(() => {
        isMounted.current = true;
        // Use setTimeout to defer the initial fetch (avoids sync setState)
        const timer = setTimeout(() => {
            if (isMounted.current) fetchData();
        }, 0);
        const interval = setInterval(fetchData, 60000);
        return () => {
            isMounted.current = false;
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [fetchData]);

    const isHealthy = data.availability >= 95;

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={definition.title || "Host Status"}
            lastUpdated={lastUpdated}
            onRetry={fetchData}
            headerAction={
                <div className={`p-1.5 rounded-md ${isHealthy ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                    <Server className="w-4 h-4" />
                </div>
            }
        >
            <div className="flex flex-col h-full justify-between pt-1 pb-2">
                <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold tracking-tight text-foreground">
                        {data.online}/{data.total}
                    </span>
                    <span className="text-sm font-medium text-muted-foreground uppercase">
                        Hosts Online
                    </span>
                </div>

                <div className="flex items-center gap-4 mt-4">
                    <div className="flex flex-col gap-1 flex-1 p-2 rounded-lg bg-surface-highlight/30 border border-white/5">
                        <span className="text-[10px] text-muted-foreground uppercase font-semibold">Availability</span>
                        <span className={`text-lg font-bold ${isHealthy ? 'text-emerald-400' : 'text-red-400'}`}>
                            {data.availability.toFixed(1)}%
                        </span>
                    </div>
                </div>
            </div>
        </EnterpriseWidgetWrapper>
    );
}
