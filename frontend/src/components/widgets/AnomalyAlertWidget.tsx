"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { useEffect, useState } from "react";
import { AlertTriangle, ShieldCheck, Activity, Search } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface AnomalyEvent {
    id: string;
    timestamp: string;
    type: string;
    severity: "low" | "medium" | "high" | "critical";
    description: string;
    affected_entity: string;
    narrative_report?: string;
}

interface SecurityWarning {
    anomalies: AnomalyEvent[];
    risk_score: number;
    active_threats: number;
}

export function AnomalyAlertWidget({ className = "" }: { className?: string }) {
    const [data, setData] = useState<SecurityWarning | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<boolean>(false);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const response = await apiFetch<SecurityWarning>("/api/v1/ai/security/early-warning");
                setData(response);
                setError(false);
            } catch (err) {
                console.error(err);
                setError(true);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
        const interval = setInterval(fetchData, 10000); // Poll every 10s
        return () => clearInterval(interval);
    }, []);

    const getSeverityColor = (severity: string) => {
        switch (severity) {
            case "critical": return "text-red-500 bg-red-500/10 border-red-500/20";
            case "high": return "text-orange-500 bg-orange-500/10 border-orange-500/20";
            case "medium": return "text-amber-500 bg-amber-500/10 border-amber-500/20";
            default: return "text-blue-500 bg-blue-500/10 border-blue-500/20";
        }
    };

    if (loading) return <div className="h-48 bg-white/5 animate-pulse rounded-xl" />;

    return (
        <GlassCard className={`p-4 ${className} ${data?.active_threats ? 'border-red-500/20' : ''}`}>
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                    <ShieldCheck className={`w-5 h-5 ${data?.active_threats ? 'text-red-400' : 'text-emerald-400'}`} />
                    <h3 className="text-lg font-bold text-white">Security Early Warning</h3>
                </div>
                {data && (
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400">Risk Score:</span>
                        <div className="relative w-24 h-2 bg-gray-700 rounded-full overflow-hidden">
                            <div
                                className={`absolute  left-0 top-0 h-full rounded-full transition-all duration-500 ${data.risk_score > 70 ? 'bg-red-500' : data.risk_score > 40 ? 'bg-amber-500' : 'bg-emerald-500'
                                    }`}
                                style={{ width: `${data.risk_score}%` }}
                            />
                        </div>
                    </div>
                )}
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {error ? (
                    <div className="flex flex-col items-center justify-center py-8 text-red-400">
                        <AlertTriangle className="w-12 h-12 mb-3 opacity-50" />
                        <p className="text-sm font-bold">Connection Failed</p>
                        <p className="text-xs opacity-70">Backend Service Unreachable</p>
                    </div>
                ) : data?.anomalies.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-gray-500">
                        <ShieldCheck className="w-12 h-12 mb-3 opacity-20" />
                        <p className="text-sm">No threats detected.</p>
                        <p className="text-xs">System is operating normally.</p>
                    </div>
                ) : (
                    data?.anomalies.map(anomaly => (
                        <div key={anomaly.id} className={`p-3 rounded-lg border ${getSeverityColor(anomaly.severity)}`}>
                            <div className="flex justify-between items-start mb-1">
                                <div className="flex items-center gap-2">
                                    {anomaly.type === 'auth_brute_force' && <AlertTriangle className="w-4 h-4" />}
                                    {anomaly.type === 'port_scan' && <Search className="w-4 h-4" />}
                                    {anomaly.type === 'traffic_spike' && <Activity className="w-4 h-4" />}
                                    <span className="font-bold text-sm uppercase tracking-wider">{anomaly.type.replace(/_/g, ' ')}</span>
                                </div>
                                <span className="text-[10px] opacity-70">{new Date(anomaly.timestamp).toLocaleTimeString()}</span>
                            </div>
                            <p className="text-sm font-medium opacity-90">{anomaly.description}</p>
                            <p className="text-xs mt-1 opacity-70 font-mono">Target: {anomaly.affected_entity}</p>

                            {anomaly.narrative_report && (
                                <div className="mt-3 text-xs bg-black/20 p-2 rounded border border-white/5 font-mono whitespace-pre-wrap">
                                    {anomaly.narrative_report.replace(/\*\*/g, '')}
                                </div>
                            )}
                        </div>
                    ))
                )}
            </div>
        </GlassCard>
    );
}

export default AnomalyAlertWidget;
