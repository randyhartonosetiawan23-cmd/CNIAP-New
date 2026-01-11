import React, { useEffect, useState } from 'react';
import { CheckCircle, Loader2 } from 'lucide-react';
import { apiFetch } from '@/utils/api';

interface ZabbixProblem {
    eventid: string;
    objectid: string;
    name: string;
    severity: string; // Usually a numeric string "0"-"5"
    acknowledged: string; // "0" or "1"
    clock: string; // Unix timestamp
    hosts: { hostid: string; name: string }[];
}

export function ActiveProblemsWidget() {
    const [problems, setProblems] = useState<ZabbixProblem[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchProblems = async () => {
        try {
            // Fetch problems with min severity 2 (Warning)
            const res = await apiFetch<ZabbixProblem[]>('/zabbix/problems?severity_min=2&limit=5');
            // Ensure response is array (apiFetch usually returns parsed JSON)
            setProblems(Array.isArray(res) ? res : []);
        } catch (error) {
            console.error("Failed to fetch Zabbix problems:", error);
            setProblems([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProblems();
        const interval = setInterval(fetchProblems, 60000); // Refresh every minute
        return () => clearInterval(interval);
    }, []);

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
        );
    }

    // Colors mapping
    const getSeverityStyles = (severity: string) => {
        switch (severity) {
            case "5": // Disaster
                return "bg-rose-500/20 text-rose-400 border-rose-500/30";
            case "4": // High
                return "bg-red-500/20 text-red-400 border-red-500/30";
            case "3": // Average
                return "bg-orange-500/20 text-orange-400 border-orange-500/30";
            case "2": // Warning
                return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
            case "1": // Info
                return "bg-blue-500/20 text-blue-400 border-blue-500/30";
            default:
                return "bg-gray-500/20 text-gray-400 border-gray-500/30";
        }
    };

    const getSeverityLabel = (severity: string) => {
        const labels: Record<string, string> = {
            "5": "DISASTER",
            "4": "HIGH",
            "3": "AVERAGE",
            "2": "WARNING",
            "1": "INFO",
            "0": "UNKNOWN"
        };
        return labels[severity] || "UNKNOWN";
    };

    const formatTime = (timestamp: string) => {
        const date = new Date(parseInt(timestamp) * 1000);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    return (
        <div className="h-full flex flex-col space-y-3 overflow-y-auto pr-2 custom-scrollbar">
            {problems.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-70">
                    <CheckCircle className="w-8 h-8 mb-2 text-emerald-500" />
                    <span className="text-sm font-medium">System Healthy</span>
                    <span className="text-xs">No active alerts detected</span>
                </div>
            ) : (
                problems.map((problem) => (
                    <div
                        key={problem.eventid}
                        className={`p-3 rounded-lg border flex flex-col gap-1 transition-all ${getSeverityStyles(problem.severity)}`}
                    >
                        <div className="flex justify-between items-start">
                            <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">
                                {getSeverityLabel(problem.severity)}
                            </span>
                            <span className="text-[10px] opacity-70 font-mono">
                                {formatTime(problem.clock)}
                            </span>
                        </div>

                        <p className="text-sm font-medium leading-tight">
                            {problem.name}
                        </p>

                        <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] bg-black/20 px-1.5 py-0.5 rounded text-current opacity-80">
                                {problem.hosts[0]?.name || "Unknown Host"}
                            </span>
                        </div>
                    </div>
                ))
            )}
        </div>
    );
}
