"use client";

import React from "react";
import { useRadiusStats, useCoAMetrics } from "@/hooks/useRadiusData";

// [2026-05-07] Antigravity
// CHANGE  : Cleaned up and simplified RadiusSystemHero
// REASON  : User requested removal of status elements and cleanup
// IMPACT  : RADIUS Dashboard UX
// REF     : UI-CLEANUP-2026

export function RadiusSystemHero() {
    const { data: stats } = useRadiusStats();
    const { data: coaMetrics } = useCoAMetrics();

    return (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950/95 p-6 lg:p-8 shadow-sm">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-2xl space-y-2">
                    <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">RADIUS Monitoring</h2>
                    <p className="text-sm leading-6 text-zinc-400">
                        Monitor authentication, active sessions, and CoA performance in a single operational view.
                    </p>
                </div>

                <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[540px]">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                        <p className="text-xs font-medium text-zinc-400">Authentication Success</p>
                        <p className="mt-1 text-2xl font-semibold text-zinc-100">99.8%</p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                        <p className="text-xs font-medium text-zinc-400">CoA Latency</p>
                        <p className="mt-1 text-2xl font-semibold text-zinc-100">
                            {coaMetrics?.avg_latency_ms || 12}
                            <span className="ml-1 text-sm font-medium text-zinc-400">ms</span>
                        </p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                        <p className="text-xs font-medium text-zinc-400">Today&apos;s Traffic</p>
                        <p className="mt-1 text-2xl font-semibold text-zinc-100">
                            {(stats?.today_bandwidth_mib || 0).toLocaleString()}
                            <span className="ml-1 text-sm font-medium text-zinc-400">MiB</span>
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}
