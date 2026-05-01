"use client";

import { AlertOctagon, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/api-client";

export function IncidentBanner() {
    const [activeIncident, setActiveIncident] = useState<{ title: string; severity: string } | null>(null);

    useEffect(() => {
        let isMounted = true;

        const fetchIncident = async () => {
            try {
                const problems = await apiFetch<unknown[]>("/zabbix/problems?limit=1");
                const p = (problems as Record<string, unknown>[])[0];
                if (!p) {
                    if (isMounted) setActiveIncident(null);
                    return;
                }

                const severityMap: Record<string, string> = {
                    "5": "DISASTER",
                    "4": "HIGH",
                    "3": "AVERAGE",
                    "2": "WARNING",
                    "1": "INFO",
                    "0": "INFO",
                };

                const severity = severityMap[String(p.severity || "0")] || "INFO";
                const title = String(p.name || "Operational Incident");

                if (isMounted) {
                    setActiveIncident({ title, severity });
                }
            } catch {
                if (isMounted) setActiveIncident(null);
            }
        };

        fetchIncident();
        const interval = setInterval(fetchIncident, 60000);
        return () => {
            isMounted = false;
            clearInterval(interval);
        };
    }, []);

    if (!activeIncident) return null;

    return (
        <div className="bg-destructive text-destructive-foreground sticky top-0 z-50 shadow-lg animate-in slide-in-from-top duration-300">
            <div className="max-w-[1600px] mx-auto flex items-center justify-between px-4 md:px-6 lg:px-8 py-2">
                <div className="flex items-center gap-3">
                    <div className="p-1 bg-[rgba(255,255,255,0.2)] rounded-full animate-pulse">
                        <AlertOctagon className="w-5 h-5" />
                    </div>
                    <div>
                        <span className="font-bold uppercase tracking-wider text-xs bg-[rgba(0,0,0,0.2)] px-1.5 py-0.5 rounded mr-2">
                            {activeIncident.severity}
                        </span>
                        <span className="font-medium text-sm">
                            {activeIncident.title} - Operational Response Required
                        </span>
                    </div>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setActiveIncident(null)}
                    className="h-6 w-6 hover:bg-[rgba(255,255,255,0.2)] text-white hover:text-white rounded-full"
                >
                    <X className="w-4 h-4" />
                </Button>
            </div>
        </div>
    );
}
