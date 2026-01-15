'use client';

/**
 * [NOC] AI Insights Panel - Campus NMS
 *
 * ML-powered recommendations and insights:
 * - Anomaly explanations
 * - Predictive alerts
 * - Action recommendations
 * - Confidence scores
 */

import { GlassCard } from '@/components/ui/GlassCard';
import { apiFetch } from '@/utils/api';
import { AnimatePresence, motion } from 'framer-motion';
import {
    AlertTriangle,
    ArrowRight,
    Brain,
    CheckCircle2,
    Lightbulb,
    RefreshCw,
    Sparkles,
    TrendingUp,
    Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

interface AIInsight {
    id: string;
    type: 'anomaly' | 'prediction' | 'recommendation' | 'trend';
    title: string;
    description: string;
    confidence: number; // 0-100
    severity: 'low' | 'medium' | 'high' | 'critical';
    action?: {
        label: string;
        href?: string;
    };
    metadata?: Record<string, unknown>;
    timestamp: string;
}

interface AIInsightsPanelProps {
    className?: string;
    maxInsights?: number;
}

const INSIGHT_ICONS = {
    anomaly: AlertTriangle,
    prediction: TrendingUp,
    recommendation: Lightbulb,
    trend: Zap,
};

const SEVERITY_COLORS = {
    low: 'border-gray-500/30 bg-gray-500/5',
    medium: 'border-blue-500/30 bg-blue-500/5',
    high: 'border-amber-500/30 bg-amber-500/5',
    critical: 'border-red-500/30 bg-red-500/5 animate-pulse',
};

const SEVERITY_TEXT = {
    low: 'text-gray-400',
    medium: 'text-blue-400',
    high: 'text-amber-400',
    critical: 'text-red-400',
};

export function AIInsightsPanel({ className = '', maxInsights = 5 }: AIInsightsPanelProps) {
    const [insights, setInsights] = useState<AIInsight[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [noData, setNoData] = useState(false);

    const fetchInsights = useCallback(async () => {
        setIsRefreshing(true);
        try {
            const response = await apiFetch<{ data: AIInsight[] }>('/analytics/insights');
            if (response?.data && response.data.length > 0) {
                setInsights(response.data.slice(0, maxInsights));
                setNoData(false);
            } else {
                // No insights available from API
                setInsights([]);
                setNoData(true);
            }
        } catch {
            // API unavailable - show empty state
            setInsights([]);
            setNoData(true);
        } finally {
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [maxInsights]);

    useEffect(() => {
        fetchInsights();
        const interval = setInterval(fetchInsights, 60000);
        return () => clearInterval(interval);
    }, [fetchInsights]);

    const overallConfidence = insights.length > 0
        ? Math.round(insights.reduce((sum, i) => sum + i.confidence, 0) / insights.length)
        : 0;

    return (
        <GlassCard className={`p-6 ${className}`}>
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-linear-to-br from-purple-500/20 to-indigo-500/20 border border-purple-500/30">
                        <Brain className="w-6 h-6 text-purple-400" />
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-white flex items-center gap-2">
                            AI Insights
                            <Sparkles className="w-4 h-4 text-amber-400" />
                        </h3>
                        <p className="text-xs text-gray-500">
                            Powered by ML Anomaly Detection
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {/* Confidence Score */}
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-lg border border-white/10">
                        <div className={`w-2 h-2 rounded-full ${overallConfidence >= 80 ? 'bg-emerald-400' :
                            overallConfidence >= 60 ? 'bg-amber-400' : 'bg-red-400'
                            }`} />
                        <span className="text-sm font-medium text-gray-300">
                            {overallConfidence}% Confidence
                        </span>
                    </div>

                    <button
                        onClick={fetchInsights}
                        disabled={isRefreshing}
                        className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                    >
                        <RefreshCw className={`w-4 h-4 text-gray-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            {/* Insights List */}
            <div className="space-y-3">
                <AnimatePresence>
                    {insights.map((insight, idx) => {
                        const Icon = INSIGHT_ICONS[insight.type];
                        const isExpanded = expandedId === insight.id;

                        return (
                            <motion.div
                                key={insight.id}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                transition={{ delay: idx * 0.05 }}
                                className={`p-4 rounded-xl border cursor-pointer transition-all ${SEVERITY_COLORS[insight.severity]} hover:bg-white/3`}
                                onClick={() => setExpandedId(isExpanded ? null : insight.id)}
                            >
                                <div className="flex items-start gap-3">
                                    <div className={`p-2 rounded-lg bg-white/5 ${SEVERITY_TEXT[insight.severity]}`}>
                                        <Icon className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-sm font-semibold text-white truncate">
                                                {insight.title}
                                            </h4>
                                            <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold ${SEVERITY_TEXT[insight.severity]} bg-white/5`}>
                                                {insight.type}
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-400 mt-1 line-clamp-2">
                                            {insight.description}
                                        </p>

                                        {/* Expanded Content */}
                                        <AnimatePresence>
                                            {isExpanded && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    className="mt-3 pt-3 border-t border-white/10"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-4 text-xs text-gray-500">
                                                            <span className="flex items-center gap-1">
                                                                <CheckCircle2 className="w-3 h-3" />
                                                                {insight.confidence}% confidence
                                                            </span>
                                                            <span>{insight.timestamp}</span>
                                                        </div>
                                                        {insight.action && (
                                                            <a
                                                                href={insight.action.href || '#'}
                                                                className="flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                                                                onClick={(e) => e.stopPropagation()}
                                                            >
                                                                {insight.action.label}
                                                                <ArrowRight className="w-3 h-3" />
                                                            </a>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    {/* Confidence Bar */}
                                    <div className="w-16 shrink-0">
                                        <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all ${insight.confidence >= 80 ? 'bg-emerald-400' :
                                                    insight.confidence >= 60 ? 'bg-amber-400' : 'bg-red-400'
                                                    }`}
                                                style={{ width: `${insight.confidence}%` }}
                                            />
                                        </div>
                                        <p className="text-[10px] text-gray-500 text-center mt-1">
                                            {insight.confidence}%
                                        </p>
                                    </div>
                                </div>
                            </motion.div>
                        );
                    })}
                </AnimatePresence>
            </div>

            {/* Empty State */}
            {(insights.length === 0 || noData) && !loading && (
                <div className="flex flex-col items-center justify-center py-8 text-gray-500">
                    {noData ? (
                        <>
                            <Brain className="w-10 h-10 mb-2 opacity-30" />
                            <p className="text-sm">AI Engine Initializing</p>
                            <p className="text-xs">Insights will appear when ML models are ready</p>
                        </>
                    ) : (
                        <>
                            <CheckCircle2 className="w-10 h-10 mb-2 text-emerald-400" />
                            <p className="text-sm">No anomalies detected</p>
                            <p className="text-xs">System operating within normal parameters</p>
                        </>
                    )}
                </div>
            )}
        </GlassCard>
    );
}

export default AIInsightsPanel;
