'use client';

/**
 * [NOC] AI Insights Panel - CNIAP Enterprise
 *
 * ML-powered recommendations and insights:
 * - Anomaly explanations
 * - Predictive alerts
 * - Action recommendations
 * - Confidence scores
 */

import { apiFetch } from '@/lib/api-client';
import { AnimatePresence, motion } from 'framer-motion';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    Lightbulb,
    Sparkles,
    TrendingUp,
    Zap,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import type { BaseWidgetProps } from '@/types/widget-base';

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
    engine?: string;
}

export interface AIInsightsPanelProps extends Partial<BaseWidgetProps> {
    maxInsights?: number;
    className?: string;
}

const INSIGHT_ICONS = {
    anomaly: AlertTriangle,
    prediction: TrendingUp,
    recommendation: Lightbulb,
    trend: Zap,
};

const SEVERITY_COLORS = {
    low: 'border-[rgba(2,6,23,0.3)] bg-[rgba(2,6,23,0.05)]',
    medium: 'border-blue-500/30 bg-blue-500/5',
    high: 'border-amber-500/30 bg-amber-500/5',
    critical: 'border-red-500/30 bg-red-500/5 shadow-[0_0_15px_-5px_rgba(239,68,68,0.4)]',
};

const SEVERITY_TEXT = {
    low: 'text-slate-400',
    medium: 'text-blue-400',
    high: 'text-amber-400',
    critical: 'text-red-400',
};

export function AIInsightsPanel({ 
    className = '', 
    maxInsights = 5,
    config = {},
    id = "ai-insights-panel",
    ...props 
}: AIInsightsPanelProps) {
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const fetchInsights = useCallback(async () => {
        const response = await apiFetch<{ data: AIInsight[] }>('/ai/insights');
        if (response?.data) {
            return response.data.slice(0, maxInsights);
        }
        return [];
    }, [maxInsights]);

    const { data: insightsData = [], state, refresh } = useWidgetData<AIInsight[]>({
        queryKey: ['ai-insights', String(maxInsights)],
        refreshInterval: config.refreshInterval || 60,
        fetchFn: fetchInsights
    });

    const insights = insightsData || [];

    const overallConfidence = insights.length > 0
        ? Math.round(insights.reduce((sum, i) => sum + i.confidence, 0) / insights.length)
        : 0;

    return (
        <BaseWidget
            id={id}
            title={config.title || "AI Intelligence"}
            subtitle="ML-powered anomaly detection & predictive alerts"
            state={state}
            onRefresh={refresh}
            className={className}
            config={{
                ...config,
                colorScheme: 'purple',
                action: (
                    <div className="flex items-center gap-2 px-3 py-1 bg-[rgba(255,255,255,0.05)] rounded-lg border border-[rgba(255,255,255,0.1)]">
                        <div className={`w-1.5 h-1.5 rounded-full ${overallConfidence >= 80 ? 'bg-emerald-400' :
                            overallConfidence >= 60 ? 'bg-amber-400' : 'bg-red-400'
                            }`} />
                        <span className="text-[10px] font-bold text-gray-300 uppercase tracking-wider">
                            {overallConfidence}% Accuracy
                        </span>
                    </div>
                )
            }}
            {...props}
        >
            <div className="space-y-3">
                <AnimatePresence mode="popLayout">
                    {insights.map((insight, idx) => {
                        const Icon = INSIGHT_ICONS[insight.type];
                        const isExpanded = expandedId === insight.id;

                        return (
                            <motion.div
                                key={insight.id}
                                layout
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ delay: idx * 0.05 }}
                                className={`p-3 rounded-xl border cursor-pointer transition-all ${SEVERITY_COLORS[insight.severity]} hover:bg-[rgba(255,255,255,0.03)] group`}
                                onClick={() => setExpandedId(isExpanded ? null : insight.id)}
                            >
                                <div className="flex items-start gap-3">
                                    <div className={`p-2 rounded-lg bg-[rgba(0,0,0,0.2)] ${SEVERITY_TEXT[insight.severity]} group-hover:scale-110 transition-transform`}>
                                        <Icon className="w-4 h-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h4 className="text-sm font-semibold text-white truncate">
                                                {insight.title}
                                            </h4>
                                            <span className={`text-[9px] px-2 py-0.5 rounded-full uppercase font-bold ${SEVERITY_TEXT[insight.severity]} bg-[rgba(255,255,255,0.05)]`}>
                                                {insight.type}
                                            </span>
                                            {insight.engine && (
                                                <span className="text-[8px] px-1.5 py-0.5 rounded border border-[rgba(255,255,255,0.1)] font-mono text-gray-500 bg-[rgba(255,255,255,0.05)]">
                                                    {insight.engine.toUpperCase()}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-400 mt-1 line-clamp-2 leading-relaxed">
                                            {insight.description}
                                        </p>

                                        {/* Expanded Content */}
                                        <AnimatePresence>
                                            {isExpanded && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.05)] overflow-hidden"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-4 text-[10px] text-gray-500">
                                                            <span className="flex items-center gap-1">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                                {insight.confidence}% confidence
                                                            </span>
                                                            <span className="flex items-center gap-1">
                                                                <Sparkles className="w-3 h-3 text-amber-500" />
                                                                {insight.timestamp}
                                                            </span>
                                                        </div>
                                                        {insight.action && (
                                                            <a
                                                                href={insight.action.href || '#'}
                                                                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-400 hover:text-indigo-300"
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

                                    {/* Confidence Sparkle Bar */}
                                    <div className="w-12 shrink-0 flex flex-col items-center justify-center h-full pt-1">
                                        <div className="h-1 w-full bg-[rgba(255,255,255,0.05)] rounded-full overflow-hidden">
                                            <motion.div
                                                initial={{ width: 0 }}
                                                animate={{ width: `${insight.confidence}%` }}
                                                className={`h-full rounded-full ${insight.confidence >= 80 ? 'bg-emerald-500' :
                                                    insight.confidence >= 60 ? 'bg-amber-500' : 'bg-red-500'
                                                    }`}
                                            />
                                        </div>
                                        <p className="text-[9px] font-mono text-gray-500 mt-1">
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
            {insights.length === 0 && state.status === 'idle' && (
                <div className="py-12">
                    <WidgetStates.Empty
                        title="AI Engine Initializing"
                        message="Deep learning models are currently analyzing network telemetry."
                        help="Insights will appear automatically when anomalies or trends are detected."
                    />
                </div>
            )}
        </BaseWidget>
    );
}

export default AIInsightsPanel;
