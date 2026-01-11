import React, { useEffect, useState } from 'react';
import { CheckCircle, ExternalLink, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/utils/api';

interface AnomalyData {
    username?: string;
    device_name?: string;
    type: string;
    severity: string;
    z_score?: number;
    z_score_download?: number;
    description?: string;
    timestamp: string;
}

interface AnomalySummary {
    traffic: AnomalyData[];
    devices: AnomalyData[];
    total: number;
}

export function AnomalyWidget() {
    const [data, setData] = useState<AnomalySummary | null>(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const fetchAnomalies = async () => {
            try {
                const res = await apiFetch<{ data: AnomalySummary }>('/analytics/anomaly/summary');
                setData(res.data);
            } catch (error) {
                console.error("Failed to fetch anomalies:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchAnomalies();
        // Refresh every 5 minutes
        const interval = setInterval(fetchAnomalies, 300000);
        return () => clearInterval(interval);
    }, []);

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
        );
    }

    const items = [...(data?.traffic || []), ...(data?.devices || [])].slice(0, 10);

    const handleDrillDown = (anomaly: AnomalyData) => {
        if (anomaly.username) {
            router.push(`/radius-users?search=${anomaly.username}`);
        } else if (anomaly.device_name) {
            router.push(`/nas?search=${anomaly.device_name}`);
        }
    };

    return (
        <div className="h-full flex flex-col space-y-3 overflow-y-auto pr-2 custom-scrollbar">
            {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-70">
                    <CheckCircle className="w-8 h-8 mb-2 text-emerald-500" />
                    <span className="text-sm font-medium">No Anomalies Detected</span>
                    <span className="text-xs">System operating within normal baselines</span>
                </div>
            ) : (
                items.map((anomaly, idx) => (
                    <div
                        key={idx}
                        onClick={() => handleDrillDown(anomaly)}
                        className="p-3 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 hover:border-indigo-500/30 transition-all group cursor-pointer active:scale-[0.98]"
                        role="button"
                        tabIndex={0}
                        title="Click to investigate"
                    >
                        <div className="flex justify-between items-start mb-1">
                            <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded flex items-center gap-1 ${(anomaly.severity === 'critical' || anomaly.severity === 'high') ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'
                                }`}>
                                {anomaly.type === 'traffic_anomaly_ml' && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                                )}
                                {anomaly.severity || 'WARNING'}
                            </span>
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground group-hover:text-indigo-300 transition-colors">
                                <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                <span>{anomaly.type.includes('ml') ? 'Score' : 'Z-Score'}: {anomaly.z_score || anomaly.z_score_download || '?'}</span>
                            </div>
                        </div>
                        <h4 className="text-sm font-medium text-white mb-0.5 truncate group-hover:text-indigo-200 transition-colors">
                            {anomaly.username || anomaly.device_name || 'Unknown Entity'}
                        </h4>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                            {anomaly.type === 'traffic_anomaly_ml' ? (
                                <span className="text-indigo-400 font-medium">✨ AI Behavioral Anomaly</span>
                            ) : (
                                anomaly.type === 'traffic_spike' ? 'Unusual Traffic Volume' : 'Bandwidth Spike'
                            )}
                        </p>
                    </div>
                ))
            )}
        </div>
    );
}
