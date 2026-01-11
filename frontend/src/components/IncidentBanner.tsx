"use client";

import { AlertOctagon, X } from "lucide-react";
import { useEffect, useState } from "react";

export function IncidentBanner() {
    // In a real app, this would subscribe to a global "AlertContext" or Zabbix/Prometheus socket
    // For now, we mock the trigger based on localStorage or demo toggle
    const [activeIncident, setActiveIncident] = useState<{ title: string; severity: string } | null>(null);

    useEffect(() => {
        // Polling or Socket logic here
        // mock: check every 10s if we should show demo incident
        const interval = setInterval(() => {
            // Mock logic: randomly show incident for demo purposes if not manually dismissed
            // setActiveIncident({ title: "CORE-SWITCH-01 Down", severity: "critical" });
        }, 10000);
        return () => clearInterval(interval);
    }, []);

    if (!activeIncident) return null;

    return (
        <div className="bg-red-500/90 text-white px-4 py-2 flex items-center justify-between sticky top-0 z-50 shadow-lg animate-in slide-in-from-top duration-300">
            <div className="flex items-center gap-3">
                <div className="p-1 bg-white/20 rounded-full animate-pulse">
                    <AlertOctagon className="w-5 h-5" />
                </div>
                <div>
                    <span className="font-bold uppercase tracking-wider text-xs bg-black/20 px-1.5 py-0.5 rounded mr-2">
                        {activeIncident.severity}
                    </span>
                    <span className="font-medium text-sm">
                        {activeIncident.title} - Operational Response Required
                    </span>
                </div>
            </div>
            <button
                onClick={() => setActiveIncident(null)}
                className="p-1 hover:bg-white/10 rounded"
            >
                <X className="w-4 h-4" />
            </button>
        </div>
    );
}
