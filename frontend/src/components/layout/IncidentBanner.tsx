// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Integrated global incident banner with live Zabbix problem data and acknowledge action.
// REASON  : The banner UI was visually acceptable but lacked operational context and behaved like placeholder copy.
// IMPACT  : Global layout alert banner, Zabbix problem visibility, and operator response workflow.
// REF     : GLOBAL-ZABBIX-INCIDENT-BANNER-2026-07-05

// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Added monitoring API fallback chain when Zabbix returns no problems.
// REASON  : Zabbix problems may be empty while monitoring alerts carry active incidents.
// IMPACT  : IncidentBanner data source resilience and uptime alert visibility.
// REF     : REMAINING-UI-POLISH-2026-07-05

"use client";

import { AlertOctagon, Check, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { acknowledgeZabbixProblem, getZabbixProblems, type ZabbixProblem } from "@/services/zabbix-api";
import { monitoringService, type Alert, type AlertSeverity } from "@/services/monitoring-api";

type BannerSeverity = "0" | "1" | "2" | "3" | "4" | "5";

type ZabbixProblemTag = {
    tag: string;
    value: string;
};

type BannerProblem = Omit<ZabbixProblem, "hosts"> & {
    hosts?: Array<{ hostid: string; name: string }>;
    tags?: ZabbixProblemTag[];
};

const SEVERITY_LABEL: Record<BannerSeverity, string> = {
    "5": "Disaster",
    "4": "High",
    "3": "Average",
    "2": "Warning",
    "1": "Information",
    "0": "Information",
};

const SEVERITY_STYLE: Record<BannerSeverity, { shell: string; badge: string; icon: string }> = {
    "5": {
        shell: "border-red-500/30 bg-red-950/95 text-red-50",
        badge: "bg-red-500/20 text-red-50 border-red-400/30",
        icon: "bg-red-500/15 text-red-100 border-red-400/25",
    },
    "4": {
        shell: "border-rose-500/30 bg-rose-950/95 text-rose-50",
        badge: "bg-rose-500/20 text-rose-50 border-rose-400/30",
        icon: "bg-rose-500/15 text-rose-100 border-rose-400/25",
    },
    "3": {
        shell: "border-orange-500/30 bg-orange-950/95 text-orange-50",
        badge: "bg-orange-500/20 text-orange-50 border-orange-400/30",
        icon: "bg-orange-500/15 text-orange-100 border-orange-400/25",
    },
    "2": {
        shell: "border-amber-500/30 bg-amber-950/95 text-amber-50",
        badge: "bg-amber-500/20 text-amber-50 border-amber-400/30",
        icon: "bg-amber-500/15 text-amber-100 border-amber-400/25",
    },
    "1": {
        shell: "border-sky-500/30 bg-sky-950/95 text-sky-50",
        badge: "bg-sky-500/20 text-sky-50 border-sky-400/30",
        icon: "bg-sky-500/15 text-sky-100 border-sky-400/25",
    },
    "0": {
        shell: "border-zinc-700/60 bg-zinc-950/95 text-zinc-100",
        badge: "bg-zinc-800/70 text-zinc-200 border-zinc-700/60",
        icon: "bg-zinc-800/70 text-zinc-200 border-zinc-700/60",
    },
};

function normalizeSeverity(severity: string | undefined): BannerSeverity {
    if (severity === "5" || severity === "4" || severity === "3" || severity === "2" || severity === "1" || severity === "0") {
        return severity;
    }
    return "0";
}

function problemAge(clock: string): string {
    const startedAtMs = Number(clock) * 1000;
    if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) return "unknown age";

    const diffSeconds = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
    if (diffSeconds < 60) return `${diffSeconds}s ago`;
    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
}

function problemTarget(problem: BannerProblem): string {
    const host = problem.hosts?.[0]?.name;
    if (host) return host;

    const targetTag = problem.tags?.find((tag) => tag.tag === "target")?.value;
    const componentTag = problem.tags?.find((tag) => tag.tag === "component")?.value;
    const classTag = problem.tags?.find((tag) => tag.tag === "class")?.value;
    return [targetTag, componentTag, classTag].filter(Boolean).join(" / ") || "Zabbix monitored service";
}

function choosePrimaryProblem(problems: BannerProblem[], dismissedIds: Set<string>): BannerProblem | null {
    const candidates = problems
        .filter((problem) => problem.acknowledged !== "1")
        .filter((problem) => !dismissedIds.has(problem.eventid));

    if (candidates.length === 0) return null;

    return [...candidates].sort((a, b) => {
        const severityDiff = Number(b.severity) - Number(a.severity);
        if (severityDiff !== 0) return severityDiff;
        return Number(b.clock) - Number(a.clock);
    })[0] ?? null;
}


/** Map a monitoring API Alert into the BannerProblem shape used by the banner. */
function monitoringAlertToBannerProblem(alert: Alert): BannerProblem {
    const severityMap: Record<AlertSeverity, BannerSeverity> = {
        disaster: "5",
        high: "4",
        average: "3",
        warning: "2",
        information: "1",
    };
    return {
        eventid: String(alert.id),
        objectid: alert.external_id ?? "",
        name: alert.title,
        severity: severityMap[alert.severity] ?? "0",
        clock: String(Math.floor(new Date(alert.triggered_at).getTime() / 1000)),
        acknowledged: alert.status === "acknowledged" ? "1" : "0",
        hosts: alert.host ? [{ hostid: alert.host, name: alert.host }] : [],
    };
}

export function IncidentBanner() {
    const [activeIncident, setActiveIncident] = useState<BannerProblem | null>(null);
    const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
    const [isAcknowledging, setIsAcknowledging] = useState(false);

    const fetchIncident = useCallback(async () => {
        try {
            // Primary: Zabbix problems (severity >= Warning)
            const problems = await getZabbixProblems({ severity_min: 2, limit: 10 }) as BannerProblem[];
            const zabbixPick = choosePrimaryProblem(problems, dismissedIds);
            if (zabbixPick) {
                setActiveIncident(zabbixPick);
                return;
            }

            // Fallback: monitoring API active alerts (may carry incidents Zabbix doesn't surface)
            try {
                const alerts = await monitoringService.getActiveAlerts(10);
                const monitoringProblems = alerts
                    .filter((a) => a.status === "active")
                    .map(monitoringAlertToBannerProblem);
                setActiveIncident(choosePrimaryProblem(monitoringProblems, dismissedIds));
            } catch {
                setActiveIncident(null);
            }
        } catch {
            // Zabbix unreachable — try monitoring API as primary
            try {
                const alerts = await monitoringService.getActiveAlerts(10);
                const monitoringProblems = alerts
                    .filter((a) => a.status === "active")
                    .map(monitoringAlertToBannerProblem);
                setActiveIncident(choosePrimaryProblem(monitoringProblems, dismissedIds));
            } catch {
                setActiveIncident(null);
            }
        }
    }, [dismissedIds]);

    useEffect(() => {
        const initialFetch = window.setTimeout(() => {
            void fetchIncident();
        }, 0);
        const interval = window.setInterval(() => {
            void fetchIncident();
        }, 60000);
        return () => {
            window.clearTimeout(initialFetch);
            window.clearInterval(interval);
        };
    }, [fetchIncident]);

    const severity = normalizeSeverity(activeIncident?.severity);
    const style = SEVERITY_STYLE[severity];
    const target = useMemo(() => activeIncident ? problemTarget(activeIncident) : "", [activeIncident]);

    const dismissIncident = () => {
        if (!activeIncident) return;
        setDismissedIds((current) => new Set(current).add(activeIncident.eventid));
        setActiveIncident(null);
    };

    const acknowledgeIncident = async () => {
        if (!activeIncident) return;
        setIsAcknowledging(true);
        try {
            await acknowledgeZabbixProblem(activeIncident.eventid, "Acknowledged from CNIAP global incident banner.");
            dismissIncident();
        } finally {
            setIsAcknowledging(false);
        }
    };

    if (!activeIncident) return null;

    return (
        <div className={cn("sticky top-0 z-50 border-b", style.shell)}>
            <div className="mx-auto flex min-h-11 max-w-[1600px] items-center justify-between gap-4 px-4 py-2 md:px-6 lg:px-8">
                <div className="flex min-w-0 items-center gap-3">
                    <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border", style.icon)}>
                        <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                    </div>

                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-semibold leading-none", style.badge)}>
                                {SEVERITY_LABEL[severity]}
                            </span>
                            <span className="text-[11px] font-semibold text-white/80">Zabbix</span>
                            <span className="hidden text-[10px] text-white/45 sm:inline">event #{activeIncident.eventid}</span>
                            <span className="hidden text-[10px] text-white/45 md:inline">{problemAge(activeIncident.clock)}</span>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-medium leading-5 text-white">
                            {activeIncident.name}
                            <span className="text-white/65"> · {target}</span>
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={acknowledgeIncident}
                        disabled={isAcknowledging}
                        className="hidden h-7 rounded border border-white/15 bg-white/5 px-2 text-[11px] font-semibold text-white/85 hover:bg-white/10 hover:text-white sm:inline-flex"
                    >
                        <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                        {isAcknowledging ? "Ack..." : "Acknowledge"}
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={dismissIncident}
                        className="h-7 w-7 rounded text-white/75 hover:bg-white/10 hover:text-white"
                        aria-label="Dismiss incident banner"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
