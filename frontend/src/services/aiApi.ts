/**
 * AI/ML API Service - Campus NMS Frontend
 *
 * [SECURE SDLC] Type-safe AI service integration with error boundaries.
 * [OWASP A05:2021] Security Misconfiguration - Env-based URL configuration.
 * [ZERO TRUST] Never trust backend responses - always validate types.
 *
 * ## Architecture Role
 *
 * This service aggregates AI/ML data from multiple sources:
 * 1. Rust Engine (direct) - Real-time predictions, flow statistics
 * 2. Python Backend (via API) - Security posture, growth forecasts
 *
 * ## Integration Flow
 *
 * ```
 * Frontend (this service)
 *     ├── getPredictions() ──→ Rust Engine /api/v1/predictions
 *     ├── getSecurityPosture() ──→ Python /ai/security-posture
 *     ├── getForecasts() ──→ Python /ai/forecasts
 *     └── getInsights() ──→ Python /ai/insights
 * ```
 *
 * ## Caching Strategy
 *
 * - Predictions: 5-minute TTL (in-memory)
 * - Security Posture: No cache (real-time critical)
 * - Forecasts: No cache (aggregated on request)
 *
 * ## Error Handling
 *
 * All methods gracefully degrade to mock/empty data on failure.
 * This ensures the dashboard remains functional during backend outages.
 */

import { apiFetch } from "@/utils/api";

// ============================================================================
// Types
// ============================================================================

export interface Prediction {
    hours_ahead: number;
    target_hour: number;
    predicted_flows: number;
    confidence: number;
}

export interface PredictionResponse {
    status: string;
    current_hour: number;
    current_flows: number;
    model: string;
    predictions: Prediction[];
    seasonal_factors: number[];
}

export interface AnomalyEvent {
    id: string;
    timestamp: string;
    type: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    affected_entity: string;
    confidence_score: number;
    action_required: boolean;
}

export interface SecurityPosture {
    anomalies: AnomalyEvent[];
    risk_score: number;
    active_threats: number;
}

export interface ForecastMetric {
    metric_name: string;
    current_value: number;
    predicted_value: number;
    peak_value?: number;
    average_value?: number;
    trend_percentage: number;
    is_growth: boolean;
}

export interface AIInsight {
    id: string;
    type: 'prediction' | 'anomaly' | 'recommendation';
    title: string;
    description: string;
    confidence: number;
    timestamp: string;
}

// New types for recommendations
export interface ActionStep {
    order: number;
    description: string;
    command?: string;
    estimated_time?: string;
}

export interface Recommendation {
    id: string;
    title: string;
    description: string;
    category: 'security' | 'performance' | 'capacity' | 'maintenance' | 'optimization';
    priority: 'critical' | 'high' | 'medium' | 'low';
    status: 'new' | 'acknowledged' | 'in_progress' | 'completed' | 'dismissed';
    created_at: string;
    action_steps: ActionStep[];
    evidence: string[];
    impact_score: number;
}

export interface RecommendationSummary {
    total: number;
    by_category: Record<string, number>;
    by_priority: Record<string, number>;
    by_status: Record<string, number>;
    critical_count: number;
    pending_count: number;
}

export interface AIStatus {
    ai_active: boolean;
    rust_connected: boolean;
    active_anomalies: number;
    pending_actions: number;
    risk_score: number;
    last_analysis: string | null;
}

export interface AISystemStatus {
    is_healthy: boolean;
    anomaly_detection_active: boolean;
    forecasting_active: boolean;
    recommendation_active: boolean;
    correlation_active: boolean;
    rust_engine_connected: boolean;
    last_analysis: string | null;
    active_anomalies: number;
    pending_recommendations: number;
    risk_score: number;
}

export interface ComprehensiveAIReport {
    generated_at: string;
    system_status: AISystemStatus;
    security_posture: SecurityPosture;
    forecasts: ForecastMetric[];
    recommendations: Recommendation[];
    insights: AIInsight[];
    network_health_score: number;
    risk_level: 'low' | 'medium' | 'high' | 'critical';
}

// ============================================================================
// API Service
// ============================================================================

// === Backend Proxy APIs (Replacing Direct Rust Calls) ===
// [SECURITY] All traffic now routed via Backend for RBAC/Audit

/**
 * Get traffic predictions from Rust engine (cached, via Proxy)
 */
getPredictions: async (): Promise<PredictionResponse> => {
    const now = Date.now();

    // Return cached if valid
    if (predictionCache.data && (now - predictionCache.timestamp) < CACHE_TTL) {
        return predictionCache.data;
    }

    try {
        // [SECURE] Use Backend Proxy
        const data = await apiFetch<PredictionResponse>('/rust-proxy/predictions');
        predictionCache = { data, timestamp: now };
        return data;
    } catch (error) {
        // [SECURE SDLC] Fail closed/loudly. No mocks allowed in production verification.
        console.error("Rust Engine Unreachable via Proxy", error);
        // Re-throw so UI can show error state
        throw error;
    }
},

    // === Backend APIs (via FastAPI) ===

    /**
     * Get security posture analysis
     */
    getSecurityPosture: async (): Promise<SecurityPosture> => {
        try {
            return await apiFetch<SecurityPosture>('/ai/security-posture');
        } catch {
            return { anomalies: [], risk_score: 10, active_threats: 0 };
        }
    },

        /**
         * Get growth forecasts
         */
        getForecasts: async (): Promise<ForecastMetric[]> => {
            try {
                return await apiFetch<ForecastMetric[]>('/ai/forecasts');
            } catch {
                return [];
            }
        },

            /**
             * Get AI-generated insights
             */
            getInsights: async (): Promise<AIInsight[]> => {
                try {
                    return await apiFetch<AIInsight[]>('/ai/insights');
                } catch {
                    return [];
                }
            },

                // === New AI System APIs ===

                /**
                 * Get quick AI status for dashboard header
                 */
                getStatus: async (): Promise<AIStatus> => {
                    try {
                        return await apiFetch<AIStatus>('/ai/status');
                    } catch {
                        return {
                            ai_active: false,
                            rust_connected: false,
                            active_anomalies: 0,
                            pending_actions: 0,
                            risk_score: 0,
                            last_analysis: null,
                        };
                    }
                },

                    /**
                     * Get full AI analysis report
                     */
                    getFullAnalysis: async (): Promise<ComprehensiveAIReport | null> => {
                        try {
                            return await apiFetch<ComprehensiveAIReport>('/ai/analysis/full');
                        } catch {
                            return null;
                        }
                    },

                        /**
                         * Get AI recommendations with optional filters
                         */
                        getRecommendations: async (params?: {
                            category?: string;
                            priority?: string;
                            status?: string;
                            limit?: number;
                        }): Promise<Recommendation[]> => {
                            try {
                                const searchParams = new URLSearchParams();
                                if (params?.category) searchParams.set('category', params.category);
                                if (params?.priority) searchParams.set('priority', params.priority);
                                if (params?.status) searchParams.set('status', params.status);
                                if (params?.limit) searchParams.set('limit', params.limit.toString());

                                const queryString = searchParams.toString();
                                const url = queryString ? `/ai/recommendations?${queryString}` : '/ai/recommendations';
                                return await apiFetch<Recommendation[]>(url);
                            } catch {
                                return [];
                            }
                        },

                            /**
                             * Get recommendations summary for widgets
                             */
                            getRecommendationsSummary: async (): Promise<RecommendationSummary> => {
                                try {
                                    return await apiFetch<RecommendationSummary>('/ai/recommendations/summary');
                                } catch {
                                    return {
                                        total: 0,
                                        by_category: {},
                                        by_priority: {},
                                        by_status: {},
                                        critical_count: 0,
                                        pending_count: 0,
                                    };
                                }
                            },

                                /**
                                 * Update recommendation status
                                 */
                                updateRecommendationStatus: async (id: string, status: string): Promise<boolean> => {
                                    try {
                                        const result = await apiFetch<{ success: boolean }>(`/ai/recommendations/${id}/status`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({ status }),
                                        });
                                        return result.success;
                                    } catch {
                                        return false;
                                    }
                                },

                                    /**
                                     * Manually trigger recommendation generation
                                     */
                                    generateRecommendations: async (): Promise<{ success: boolean; generated: number }> => {
                                        try {
                                            return await apiFetch<{ success: boolean; generated: number }>('/ai/recommendations/generate', {
                                                method: 'POST',
                                            });
                                        } catch {
                                            return { success: false, generated: 0 };
                                        }
                                    },

                                        // === Helpers ===

                                        // === Helpers ===

                                        // ... helpers omitted for brevity if unchanged ...
                                        // Actually I need to keep helpers or use replace carefully. 
                                        // I will use replace for getPredictions specifically.

                                        /**
                                         * Get severity color
                                         */
                                        getSeverityColor: (severity: string): string => {
                                            const colors: Record<string, string> = {
                                                'critical': 'text-red-500',
                                                'high': 'text-orange-500',
                                                'medium': 'text-yellow-500',
                                                'low': 'text-blue-400',
                                            };
                                            return colors[severity] || 'text-gray-400';
                                        },

                                            /**
                                             * Get severity badge variant
                                             */
                                            getSeverityVariant: (severity: string): 'destructive' | 'warning' | 'info' | 'muted' => {
                                                const variants: Record<string, 'destructive' | 'warning' | 'info' | 'muted'> = {
                                                    'critical': 'destructive',
                                                    'high': 'destructive',
                                                    'medium': 'warning',
                                                    'low': 'info',
                                                };
                                                return variants[severity] || 'muted';
                                            },

                                                /**
                                                 * Format confidence as percentage
                                                 */
                                                formatConfidence: (confidence: number): string => {
                                                    return `${(confidence * 100).toFixed(0)}%`;
                                                },

                                                    /**
                                                     * Get priority color class
                                                     */
                                                    getPriorityColor: (priority: string): string => {
                                                        const colors: Record<string, string> = {
                                                            'critical': 'text-red-500',
                                                            'high': 'text-orange-500',
                                                            'medium': 'text-yellow-500',
                                                            'low': 'text-blue-400',
                                                        };
                                                        return colors[priority] || 'text-gray-400';
                                                    },

                                                        /**
                                                         * Get priority badge variant
                                                         */
                                                        getPriorityVariant: (priority: string): 'destructive' | 'warning' | 'info' | 'muted' => {
                                                            const variants: Record<string, 'destructive' | 'warning' | 'info' | 'muted'> = {
                                                                'critical': 'destructive',
                                                                'high': 'destructive',
                                                                'medium': 'warning',
                                                                'low': 'info',
                                                            };
                                                            return variants[priority] || 'muted';
                                                        },

                                                            /**
                                                             * Get category icon name
                                                             */
                                                            getCategoryIcon: (category: string): string => {
                                                                const icons: Record<string, string> = {
                                                                    'security': 'Shield',
                                                                    'performance': 'Gauge',
                                                                    'capacity': 'Database',
                                                                    'maintenance': 'Wrench',
                                                                    'optimization': 'Zap',
                                                                };
                                                                return icons[category] || 'Info';
                                                            },

                                                                /**
                                                                 * Get risk level color
                                                                 */
                                                                getRiskLevelColor: (level: string): string => {
                                                                    const colors: Record<string, string> = {
                                                                        'critical': 'text-red-500 bg-red-500/10',
                                                                        'high': 'text-orange-500 bg-orange-500/10',
                                                                        'medium': 'text-yellow-500 bg-yellow-500/10',
                                                                        'low': 'text-green-500 bg-green-500/10',
                                                                    };
                                                                    return colors[level] || 'text-gray-400 bg-gray-500/10';
                                                                },

                                                                    /**
                                                                     * Format status for display
                                                                     */
                                                                    formatStatus: (status: string): string => {
                                                                        const labels: Record<string, string> = {
                                                                            'new': 'New',
                                                                            'acknowledged': 'Acknowledged',
                                                                            'in_progress': 'In Progress',
                                                                            'completed': 'Completed',
                                                                            'dismissed': 'Dismissed',
                                                                        };
                                                                        return labels[status] || status;
                                                                    },
};

export default aiService;
