/**
 * AI Status Indicator
 *
 * Compact status indicator showing AI system health.
 * Shows active anomalies, pending recommendations, and risk score.
 */

import type { AIStatus } from '@/services/aiApi';
import { aiService } from '@/services/aiApi';
import { AlertTriangle, Brain, CheckCircle, Loader2, Sparkles, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

const RISK_COLORS: Record<string, string> = {
    critical: 'text-red-400 bg-red-500/20',
    high: 'text-orange-400 bg-orange-500/20',
    medium: 'text-yellow-400 bg-yellow-500/20',
    low: 'text-emerald-400 bg-emerald-500/20',
};

function getRiskLevel(score: number): string {
    if (score >= 70) return 'critical';
    if (score >= 50) return 'high';
    if (score >= 30) return 'medium';
    return 'low';
}

export function AIStatusIndicator() {
    const [status, setStatus] = useState<AIStatus | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStatus = async () => {
            try {
                const data = await aiService.getStatus();
                setStatus(data);
            } catch (error) {
                console.error('Failed to fetch AI status:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchStatus();
        // Refresh every 30 seconds
        const interval = setInterval(fetchStatus, 30000);
        return () => clearInterval(interval);
    }, []);

    if (loading) {
        return (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                <span className="text-xs text-muted-foreground">AI Loading...</span>
            </div>
        );
    }

    if (!status) {
        return (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20">
                <WifiOff className="w-4 h-4 text-red-400" />
                <span className="text-xs text-red-400">AI Offline</span>
            </div>
        );
    }

    const riskLevel = getRiskLevel(status.risk_score);
    const riskColor = RISK_COLORS[riskLevel];

    return (
        <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-all cursor-pointer group">
            {/* AI Active Indicator */}
            <div className="flex items-center gap-1.5">
                <div className={`relative ${status.ai_active ? 'text-indigo-400' : 'text-gray-400'}`}>
                    <Brain className="w-4 h-4" />
                    {status.ai_active && (
                        <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                </div>
                <span className="text-xs font-medium text-white hidden sm:inline">AI</span>
            </div>

            {/* Divider */}
            <div className="w-px h-4 bg-white/10" />

            {/* Risk Score */}
            <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded ${riskColor}`}>
                {status.risk_score > 0 ? (
                    <AlertTriangle className="w-3 h-3" />
                ) : (
                    <CheckCircle className="w-3 h-3" />
                )}
                <span className="text-[10px] font-bold">{status.risk_score}</span>
            </div>

            {/* Active Anomalies */}
            {status.active_anomalies > 0 && (
                <div className="flex items-center gap-1 text-amber-400">
                    <Sparkles className="w-3 h-3" />
                    <span className="text-[10px] font-medium">{status.active_anomalies}</span>
                </div>
            )}

            {/* Pending Actions */}
            {status.pending_actions > 0 && (
                <div className="flex items-center gap-1 text-indigo-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                    <span className="text-[10px] font-medium">{status.pending_actions} actions</span>
                </div>
            )}

            {/* Rust Engine Status */}
            <div
                className={`w-2 h-2 rounded-full ${status.rust_connected ? 'bg-emerald-500' : 'bg-gray-500'
                    }`}
                title={status.rust_connected ? 'Rust Engine Connected' : 'Rust Engine Disconnected'}
            />
        </div>
    );
}

export default AIStatusIndicator;
