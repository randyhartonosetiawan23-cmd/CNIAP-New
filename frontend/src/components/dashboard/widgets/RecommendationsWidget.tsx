/**
 * AI Recommendations Widget
 *
 * Displays AI-generated recommendations with priority indicators.
 * Supports filtering by category and status updates.
 */

import type { Recommendation, RecommendationSummary } from '@/services/aiApi';
import { aiService } from '@/services/aiApi';
import {
    AlertTriangle,
    CheckCircle,
    ChevronRight,
    Database,
    Gauge,
    Loader2,
    Shield,
    Sparkles,
    Wrench,
    Zap,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';

const CATEGORY_ICONS: Record<string, React.ElementType> = {
    security: Shield,
    performance: Gauge,
    capacity: Database,
    maintenance: Wrench,
    optimization: Zap,
};

const PRIORITY_COLORS: Record<string, string> = {
    critical: 'bg-red-500/20 text-red-400 border-red-500/30',
    high: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    medium: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    low: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
};

const STATUS_COLORS: Record<string, string> = {
    new: 'bg-indigo-500/20 text-indigo-300',
    acknowledged: 'bg-purple-500/20 text-purple-300',
    in_progress: 'bg-cyan-500/20 text-cyan-300',
    completed: 'bg-green-500/20 text-green-300',
    dismissed: 'bg-gray-500/20 text-gray-400',
};

export function RecommendationsWidget() {
    const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
    const [summary, setSummary] = useState<RecommendationSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const router = useRouter();

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const [recs, summ] = await Promise.all([
                aiService.getRecommendations({
                    category: selectedCategory || undefined,
                    status: 'new',
                    limit: 10,
                }),
                aiService.getRecommendationsSummary(),
            ]);
            setRecommendations(recs);
            setSummary(summ);
        } catch (error) {
            console.error('Failed to fetch recommendations:', error);
        } finally {
            setLoading(false);
        }
    }, [selectedCategory]);

    useEffect(() => {
        fetchData();
        // Refresh every 5 minutes
        const interval = setInterval(fetchData, 300000);
        return () => clearInterval(interval);
    }, [fetchData]);

    const handleAcknowledge = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const success = await aiService.updateRecommendationStatus(id, 'acknowledged');
        if (success) {
            setRecommendations((prev) =>
                prev.map((r) => (r.id === id ? { ...r, status: 'acknowledged' } : r))
            );
        }
    };

    const handleViewDetails = (rec: Recommendation) => {
        // Navigate to recommendations page with details
        router.push(`/ai/recommendations?id=${rec.id}`);
    };

    if (loading) {
        return (
            <div className="h-full flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            {/* Header with summary */}
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <span className="text-sm font-medium text-white">AI Recommendations</span>
                </div>
                {summary && (
                    <div className="flex items-center gap-2">
                        {summary.critical_count > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 font-medium">
                                {summary.critical_count} Critical
                            </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                            {summary.pending_count} pending
                        </span>
                    </div>
                )}
            </div>

            {/* Category filters */}
            <div className="flex gap-1 mb-3 flex-wrap">
                <button
                    onClick={() => setSelectedCategory(null)}
                    className={`text-[10px] px-2 py-1 rounded-full transition-all ${!selectedCategory
                            ? 'bg-indigo-500/30 text-indigo-300 border border-indigo-500/50'
                            : 'bg-white/5 text-muted-foreground hover:bg-white/10'
                        }`}
                >
                    All
                </button>
                {Object.entries(CATEGORY_ICONS).map(([cat, Icon]) => (
                    <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`text-[10px] px-2 py-1 rounded-full flex items-center gap-1 transition-all ${selectedCategory === cat
                                ? 'bg-indigo-500/30 text-indigo-300 border border-indigo-500/50'
                                : 'bg-white/5 text-muted-foreground hover:bg-white/10'
                            }`}
                    >
                        <Icon className="w-3 h-3" />
                        <span className="capitalize">{cat}</span>
                    </button>
                ))}
            </div>

            {/* Recommendations list */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {recommendations.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-70">
                        <CheckCircle className="w-8 h-8 mb-2 text-emerald-500" />
                        <span className="text-sm font-medium">All Caught Up!</span>
                        <span className="text-xs">No pending recommendations</span>
                    </div>
                ) : (
                    recommendations.map((rec) => {
                        const CategoryIcon = CATEGORY_ICONS[rec.category] || AlertTriangle;
                        return (
                            <div
                                key={rec.id}
                                onClick={() => handleViewDetails(rec)}
                                className="p-3 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 hover:border-indigo-500/30 transition-all group cursor-pointer active:scale-[0.98]"
                                role="button"
                                tabIndex={0}
                            >
                                <div className="flex justify-between items-start mb-2">
                                    <div className="flex items-center gap-2">
                                        <div
                                            className={`p-1.5 rounded ${PRIORITY_COLORS[rec.priority]} border`}
                                        >
                                            <CategoryIcon className="w-3 h-3" />
                                        </div>
                                        <span
                                            className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${PRIORITY_COLORS[rec.priority]}`}
                                        >
                                            {rec.priority}
                                        </span>
                                    </div>
                                    <span
                                        className={`text-[10px] px-1.5 py-0.5 rounded ${STATUS_COLORS[rec.status]}`}
                                    >
                                        {aiService.formatStatus(rec.status)}
                                    </span>
                                </div>

                                <h4 className="text-sm font-medium text-white mb-1 line-clamp-1 group-hover:text-indigo-200 transition-colors">
                                    {rec.title}
                                </h4>
                                <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                                    {rec.description}
                                </p>

                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-muted-foreground">
                                        {rec.action_steps.length} action
                                        {rec.action_steps.length !== 1 ? 's' : ''} required
                                    </span>
                                    <div className="flex items-center gap-2">
                                        {rec.status === 'new' && (
                                            <button
                                                onClick={(e) => handleAcknowledge(rec.id, e)}
                                                className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 transition-colors"
                                            >
                                                Acknowledge
                                            </button>
                                        )}
                                        <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all" />
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}

export default RecommendationsWidget;
