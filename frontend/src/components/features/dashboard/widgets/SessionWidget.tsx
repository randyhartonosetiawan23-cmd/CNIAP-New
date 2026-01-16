"use client";

import React, { useEffect, useState, useRef } from "react";
import { Wifi, TrendingUp, Users } from "lucide-react";
import { apiFetch } from "@/utils/api";
import type { EnterpriseWidgetProps, OperationalState } from "@/types/widget-enterprise";
import { EnterpriseWidgetWrapper } from "@/components/dashboard/core/EnterpriseWidgetWrapper";

interface SessionCounts {
    active_sessions: number;
    today_sessions: number;
    unique_users_today: number;
}

export default function SessionWidget({ definition, context: _context, onInteraction: _onInteraction }: EnterpriseWidgetProps) {
    const [data, setData] = useState<SessionCounts | null>(null);
    const [state, setState] = useState<OperationalState>('LOADING');
    const [lastUpdated, setLastUpdated] = useState<Date | undefined>(undefined);
    const isMounted = useRef(true);

    const fetchData = React.useCallback(async () => {
        try {
            // Correct endpoint matched with backend/app/domains/radius/router.py
            const res = await apiFetch<SessionCounts>("/radius/sessions/count");
            if (!isMounted.current) return;
            setData(res);
            setLastUpdated(new Date());
            setState('IDLE');
        } catch (err) {
            console.error("Failed to fetch session counts:", err);
            if (isMounted.current) setState('ERROR');
        }
    }, []);

    useEffect(() => {
        isMounted.current = true;
        // Use setTimeout to defer the initial fetch (avoids sync setState)
        const timer = setTimeout(() => {
            if (isMounted.current) fetchData();
        }, 0);
        const interval = setInterval(fetchData, 30000); // 30s refresh
        return () => {
            isMounted.current = false;
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [fetchData]);

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={definition.title || "Active Sessions"}
            lastUpdated={lastUpdated}
            onRetry={fetchData}
            headerAction={
                <div className="p-1.5 rounded-md bg-sky-500/10 text-sky-400">
                    <Wifi className="w-4 h-4" />
                </div>
            }
        >
            {data && (
                <div className="flex flex-col justify-between h-full pt-1 pb-2">
                    <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold tracking-tight text-foreground">
                            {data.active_sessions.toLocaleString()}
                        </span>
                        <span className="text-sm font-medium text-muted-foreground uppercase">
                            Sessions
                        </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mt-4">
                        <div className="flex flex-col gap-1 p-3 rounded-lg bg-surface-highlight/30 border border-white/5">
                            <span className="text-[10px] text-muted-foreground uppercase font-semibold">Unique Users</span>
                            <div className="flex items-center gap-2 text-sky-400">
                                <Users className="w-3.5 h-3.5" />
                                <span className="text-lg font-bold">{data.unique_users_today}</span>
                            </div>
                        </div>
                        <div className="flex flex-col gap-1 p-3 rounded-lg bg-surface-highlight/30 border border-white/5">
                            <span className="text-[10px] text-muted-foreground uppercase font-semibold">Total Today</span>
                            <div className="flex items-center gap-2 text-emerald-400">
                                <TrendingUp className="w-3.5 h-3.5" />
                                <span className="text-lg font-bold">{data.today_sessions.toLocaleString()}</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </EnterpriseWidgetWrapper>
    );
}
