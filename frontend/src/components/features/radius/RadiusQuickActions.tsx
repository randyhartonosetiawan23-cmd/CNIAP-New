"use client";

import React, { useState } from "react";
import { 
    ShieldAlert, 
    Database, 
    Download,
    Loader2
} from "lucide-react";
import { 
    reconcileStaleSessions, 
    enforceQuotas, 
    exportNasXlsx 
} from "@/services/radius-api";
import { toast } from "react-hot-toast";
import { cn } from "@/lib/utils";

// [2026-05-06] Antigravity
// CHANGE  : Created RadiusQuickActions for administrative tasks
// REASON  : Add feature depth to RADIUS Dashboard overhaul
// IMPACT  : RADIUS Control Center UI
// REF     : RADIUS-UI-OVERHAUL-2026

export function RadiusQuickActions() {
    const [loadingAction, setLoadingAction] = useState<string | null>(null);
    const getActionDetail = (value: unknown): string => {
        if (typeof value !== "object" || value === null) {
            return "";
        }
        const record = value as { message?: string; data?: { count?: number } };
        if (record.message) {
            return record.message;
        }
        if (typeof record.data?.count === "number") {
            return `${record.data.count} sessions processed.`;
        }
        return "";
    };

    const handleAction = async (name: string, fn: () => Promise<unknown>, successMsg: string) => {
        setLoadingAction(name);
        try {
            const res = await fn();
            const detail = getActionDetail(res);
            toast.success(`${successMsg}${detail ? `: ${detail}` : ""}`);
        } catch (error) {
            console.error(error);
            toast.error(`Action Failed: ${name}`);
        } finally {
            setLoadingAction(null);
        }
    };

    const actions = [
        {
            name: "Update quota",
            icon: ShieldAlert,
            color: "text-amber-500",
            bg: "bg-amber-500/10",
            onClick: () => handleAction("Update quota", enforceQuotas, "Quota enforcement successful"),
            description: "Disconnect users exceeding bandwidth limits."
        },
        {
            name: "Reconcile stale",
            icon: Database,
            color: "text-blue-500",
            bg: "bg-blue-500/10",
            onClick: () => handleAction("Reconcile stale", () => reconcileStaleSessions(60), "Stale session cleanup successful"),
            description: "Clear ghost sessions inactive for > 60m."
        },
        {
            name: "Export nas data",
            icon: Download,
            color: "text-emerald-500",
            bg: "bg-emerald-500/10",
            onClick: () => exportNasXlsx(),
            description: "Download nas inventory in xlsx format."
        }
    ];

    return (
        <section className="space-y-3">
            <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-zinc-100">Quick actions</h3>
                <p className="text-xs text-zinc-500">Radius administrative operations</p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {actions.map((action) => (
                <button
                    key={action.name}
                    onClick={action.onClick}
                    disabled={!!loadingAction}
                    className={cn(
                        "flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900",
                        loadingAction === action.name && "opacity-70 cursor-not-allowed"
                    )}
                >
                    <div className="flex items-center justify-between">
                        <div className={cn("p-2 rounded-lg border border-white/5", action.bg)}>
                            {loadingAction === action.name ? (
                                <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
                            ) : (
                                <action.icon className={cn("w-4 h-4", action.color)} />
                            )}
                        </div>
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-zinc-100">{action.name}</h4>
                        <p className="mt-1 text-xs leading-5 text-zinc-400">{action.description}</p>
                    </div>
                </button>
            ))}
        </div>
        </section>
    );
}
