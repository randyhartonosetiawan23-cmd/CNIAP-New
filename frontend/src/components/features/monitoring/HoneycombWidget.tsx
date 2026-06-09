"use client";

import React, { useEffect, useState } from "react";
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/Tooltip";
import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { BaseWidgetProps } from "@/types/widget-base";
import { WidgetStates } from '@/components/widgets/states/WidgetStates';

// Types derived from backend endpoint /zabbix/visualization/honeycomb
interface HoneycombCell {
    hostId: string;
    name: string;
    status: number; // 0=OK, 1=Problem
    severity?: number; // 0-5
    value?: string; // e.g. "12%" or "Up"
    maintenance: boolean;
}

interface HoneycombData {
    nodes: HoneycombCell[];
    summary: {
        total: number;
        problems: number;
        maintenance: number;
    };
}

export function HoneycombWidget(props: BaseWidgetProps) {
    const [data, setData] = useState<HoneycombData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const refreshInterval = (props.config?.refreshInterval || 60) * 1000;
    const itemKey = props.config?.dataSource?.params?.itemKey || "system.cpu.load[percpu,avg1]";

    useEffect(() => {
        let isMounted = true;
        const fetchData = async () => {
            try {
                // Real Integration Only - No Mocks
                const result = await apiFetch<HoneycombData>(`/zabbix/visualization/honeycomb?item_key=${itemKey}`);

                if (isMounted) {
                    if (result) {
                        setData(result);
                    }
                    setLoading(false);
                }
            } catch (err) {
                if (isMounted) {
                    setError(err as Error);
                    setLoading(false);
                }
            }
        };

        fetchData();
        const interval = setInterval(fetchData, refreshInterval);
        return () => {
            isMounted = false;
            clearInterval(interval);
        };
    }, [refreshInterval, itemKey]);

    // Color logic
    const getHexColor = (node: HoneycombCell) => {
        if (node.maintenance) return "bg-warning/10 border-warning/30 text-warning";
        if (node.status === 0) return "bg-success/10 border-success/30 text-success hover:bg-success/20";
        // Problem colors based on severity
        if (node.severity && node.severity >= 4) return "bg-destructive/10 border-destructive/40 text-destructive animate-pulse-slow hover:bg-destructive/20";
        return "bg-warning/10 border-warning/30 text-warning";
    };

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "System Health Honeycomb"}
            state={{
                status: loading ? 'loading' : error ? 'error' : 'idle',
                error: error || undefined,
                lastUpdated: new Date()
            }}
            contentClassName="p-4"
            action={
                <div className="flex items-center gap-3 text-[10px] uppercase font-bold text-muted-foreground">
                    <div className="flex items-center gap-1.5 ">
                        <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                        <span>Online: {typeof data?.summary?.total === 'number' ? (data!.summary!.total - (data!.summary!.problems || 0)) : 0}</span>
                    </div>
                    {data?.summary?.problems && data.summary.problems > 0 && (
                        <div className="flex items-center gap-1.5 text-destructive">
                            <span className="w-2 h-2 rounded-full bg-destructive animate-bounce" />
                            <span>Issues: {data!.summary!.problems}</span>
                        </div>
                    )}
                </div>
            }
        >
            {(!data || (data.nodes || []).length === 0) ? (
                <WidgetStates.Empty
                    title="No honeycomb data"
                    message="No device status tiles returned."
                    help="Check Zabbix visualization endpoint and item key."
                />
            ) : (
                <div className="h-full w-full overflow-y-auto custom-scrollbar flex flex-wrap content-start gap-1.5">
                    <TooltipProvider delayDuration={0}>
                        <AnimatePresence>
                            {(data?.nodes ?? []).map((node, i) => (
                                <Tooltip key={node.hostId}>
                                    <TooltipTrigger asChild>
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            transition={{ delay: i * 0.01, type: "spring", stiffness: 200, damping: 20 }}
                                            className={cn(
                                                "relative w-10 h-10 md:w-12 md:h-12 flex items-center justify-center rounded-lg border backdrop-blur-sm cursor-pointer transition-all duration-300 hover:scale-110 hover:shadow-lg hover:shadow-[rgba(0,0,0,0.2)] hover:z-10",
                                                getHexColor(node)
                                            )}
                                        >
                                            <div className="text-[9px] font-black opacity-80">
                                                {node.value ? node.value : <Activity className="w-4 h-4" />}
                                            </div>
                                            {/* Status Dot */}
                                            <div className={cn(
                                                "absolute top-1 right-1 w-1.5 h-1.5 rounded-full",
                                                node.status === 0 ? "bg-success" : "bg-destructive shadow-[0_0_8px_var(--color-destructive)]"
                                            )} />
                                        </motion.div>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="bg-[rgba(0,0,0,0.8)] backdrop-blur-xl border border-[rgba(255,255,255,0.1)] text-xs p-3">
                                        <div className="font-bold mb-1 flex items-center gap-2">
                                            {node.name}
                                            {node.status === 0 ? (
                                                <CheckCircle2 className="w-3 h-3 text-success" />
                                            ) : (
                                                <AlertTriangle className="w-3 h-3 text-destructive" />
                                            )}
                                        </div>
                                        <div className="text-[rgba(255,255,255,0.6)]">
                                            Value: <span className="text-white font-mono">{node.value || "N/A"}</span>
                                        </div>
                                        {node.maintenance && <div className="text-warning mt-1 text-[10px] uppercase font-bold">Maintenance Mode</div>}
                                    </TooltipContent>
                                </Tooltip>
                            ))}
                        </AnimatePresence>
                    </TooltipProvider>
                </div>
            )}
        </BaseWidget>
    );
}

export default HoneycombWidget;
