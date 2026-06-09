/**
 * Enhanced Top Domains Widget - CNIAP v2
 * 
 * Standardized using BaseWidget architecture for high-traffic domain analytics.
 */

"use client";

import React, { useMemo } from "react";
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useTopDomains } from "@/hooks/useTrafficData";
import { formatBytes } from "@/utils/format";
import {
    flexRender,
    getCoreRowModel,
    useReactTable,
    createColumnHelper
} from "@tanstack/react-table";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Globe, ChevronRight } from "lucide-react";
import type { BaseWidgetProps } from '@/types/widget-base';

interface DomainStat {
    rank: number;
    domain: string;
    hits: number;
    bandwidth: number;
    category: string;
    reputation: number;
}


export function TopDomainsWidget(props: BaseWidgetProps) {
    const legacyLimit = (props.config as { limit?: number } | undefined)?.limit;
    const limit = (props.config?.dataSource?.params?.limit as number) || legacyLimit || 10;

    // We can't really use useWidgetData around a hook like useTopDomains 
    // unless we extract the fetcher function. 
    // For now, we'll map the state from useTopDomains manually to keep it standard.
    const { data: apiData, isLoading, error } = useTopDomains(24, limit);

    const state = useMemo(() => {
        if (isLoading) return { status: 'loading' as const };
        if (error) return { status: 'error' as const, error: error as Error };
        if (!apiData || apiData.length === 0) return { status: 'empty' as const };
        return { status: 'idle' as const, lastUpdated: new Date() };
    }, [isLoading, error, apiData]);

    const data = useMemo(() => {
        if (!apiData) return [];
        return apiData.map((item: { domain: string, hits: number, bytes: number, category: string, reputation: number }, index: number) => ({
            rank: index + 1,
            domain: item.domain,
            hits: item.hits,
            bandwidth: item.bytes,
            category: item.category,
            reputation: item.reputation
        }));
    }, [apiData]);

    const columnHelper = createColumnHelper<DomainStat>();
    const columns = useMemo(() => [
        columnHelper.accessor("domain", {
            header: "Domain / Hostname",
            cell: info => (
                <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-slate-900 border border-[rgba(255,255,255,0.05)] flex items-center justify-center">
                        <Globe className="w-3.5 h-3.5 text-[rgba(6,182,212,0.7)]" />
                    </div>
                    <span className="font-bold text-xs truncate max-w-[140px] text-[rgba(255,255,255,0.8)]">{info.getValue()}</span>
                </div>
            ),
        }),
        columnHelper.accessor("hits", {
            header: "Hits",
            cell: info => (
                <span className="text-xs font-black text-slate-300">
                    {info.getValue().toLocaleString()}
                </span>
            ),
        }),
        columnHelper.accessor("bandwidth", {
            header: "Traffic",
            cell: info => <span className="text-[10px] font-mono text-[rgba(6,182,212,0.8)]">{formatBytes(info.getValue())}</span>,
        }),
        columnHelper.accessor("category", {
            header: "Risk Status",
            cell: info => {
                const val = info.getValue().toLowerCase();
                let variant: "success" | "warning" | "destructive" | "info" = "success";
                if (val === "malicious" || val === "blocked") variant = "destructive";
                if (val === "suspicious") variant = "warning";

                return (
                    <Badge variant={variant} className="text-[8px] h-4 px-1.5 uppercase font-black border-none">
                        {val}
                    </Badge>
                );
            }
        }),
    ], [columnHelper]);

    // eslint-disable-next-line react-hooks/incompatible-library
    const table = useReactTable({
        data,
        columns,
        getCoreRowModel: getCoreRowModel(),
    });

    return (
        <BaseWidget
            {...props}
            title={props.config?.title || "High-Traffic Domains"}
            state={state}
            contentClassName="p-0"
        >
            <div className="flex flex-col h-full bg-transparent">
                    <div className="flex-1 overflow-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 bg-[rgba(255,255,255,0.05)] backdrop-blur-md z-10">
                            {table.getHeaderGroups().map(headerGroup => (
                                <tr key={headerGroup.id}>
                                    {headerGroup.headers.map(header => (
                                        <th key={header.id} className="px-3 py-2 text-[9px] font-black uppercase tracking-widest text-muted-foreground border-b border-[rgba(255,255,255,0.05)]">
                                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                        </th>
                                    ))}
                                </tr>
                            ))}
                        </thead>
                        <tbody className="divide-y divide-white/[0.03]">
                            {table.getRowModel().rows.map(row => (
                                <tr key={row.id} className="hover:bg-[rgba(255,255,255,0.05)] transition-colors group">
                                    {row.getVisibleCells().map(cell => (
                                        <td key={cell.id} className="px-3 py-2.5 align-middle">
                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="px-3 py-2.5 border-t border-[rgba(255,255,255,0.05)] bg-white/[0.02] text-center backdrop-blur-sm">
                    <Button variant="ghost" size="sm" className="h-6 text-[10px] uppercase font-black text-muted-foreground hover:text-primary gap-1">
                        Full Traffic Report <ChevronRight className="w-3 h-3" />
                    </Button>
                </div>
            </div>
        </BaseWidget>
    );
}

export default TopDomainsWidget;
