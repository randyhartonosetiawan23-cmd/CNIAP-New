"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { GlassCard } from "@/components/ui/GlassCard";
import {
    Brain,
    TrendingUp,
    AlertTriangle,
    Shield,
    RefreshCw,
    Zap,
    LineChart,
    Clock,
    Target,
} from "lucide-react";
import type { PredictionResponse, SecurityPosture, AnomalyEvent } from "@/services/aiApi";
import aiService from "@/services/aiApi";

export default function AIPage() {
    const [predictions, setPredictions] = useState<PredictionResponse | null>(null);
    const [security, setSecurity] = useState<SecurityPosture | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

    // Load data
    const loadData = async () => {
        setIsLoading(true);
        try {
            const [pred, sec] = await Promise.all([
                aiService.getPredictions(),
                aiService.getSecurityPosture(),
            ]);
            setPredictions(pred);
            setSecurity(sec);
            setLastRefresh(new Date());
        } catch (err) {
            console.error("Failed to load AI data:", err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
        // Auto-refresh every 5 minutes
        const interval = setInterval(loadData, 5 * 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    // Calculate prediction stats
    const predictionStats = useMemo(() => {
        if (!predictions?.predictions) return { avg: 0, peak: 0, peakHour: 0 };
        const preds = predictions.predictions;
        const avg = preds.reduce((s, p) => s + p.predicted_flows, 0) / preds.length;
        const peak = Math.max(...preds.map(p => p.predicted_flows));
        const peakHour = preds.find(p => p.predicted_flows === peak)?.target_hour ?? 0;
        return { avg: Math.round(avg), peak, peakHour };
    }, [predictions]);

    // Get risk level
    const getRiskLevel = (score: number) => {
        if (score >= 70) return { label: "Critical", color: "text-red-500", variant: "destructive" as const };
        if (score >= 50) return { label: "High", color: "text-orange-500", variant: "warning" as const };
        if (score >= 30) return { label: "Medium", color: "text-yellow-500", variant: "warning" as const };
        return { label: "Low", color: "text-green-500", variant: "success" as const };
    };

    const riskLevel = security ? getRiskLevel(security.risk_score) : getRiskLevel(0);

    return (
        <div className="flex-1 space-y-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                        <Brain className="h-8 w-8 text-purple-400" />
                        AI Intelligence
                    </h1>
                    <p className="text-gray-400">
                        Predictive analytics, anomaly detection, and insights
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    <span className="text-sm text-gray-500">
                        Updated: {lastRefresh.toLocaleTimeString()}
                    </span>
                    <EnhancedButton
                        variant="secondary"
                        leftIcon={<RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />}
                        onClick={loadData}
                        disabled={isLoading}
                    >
                        Refresh
                    </EnhancedButton>
                </div>
            </div>

            {/* Top Stats */}
            <div className="grid gap-4 md:grid-cols-4">
                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Risk Score</span>
                        <Shield className={`h-4 w-4 ${riskLevel.color}`} />
                    </div>
                    <div className={`text-3xl font-bold ${riskLevel.color}`}>
                        {security?.risk_score ?? 0}
                    </div>
                    <Badge variant={riskLevel.variant}>{riskLevel.label}</Badge>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Active Threats</span>
                        <AlertTriangle className="h-4 w-4 text-orange-400" />
                    </div>
                    <div className="text-3xl font-bold text-white">
                        {security?.active_threats ?? 0}
                    </div>
                    <p className="text-xs text-gray-500">Requiring action</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Predicted Peak</span>
                        <TrendingUp className="h-4 w-4 text-blue-400" />
                    </div>
                    <div className="text-3xl font-bold text-white">
                        {predictionStats.peak.toLocaleString()}
                    </div>
                    <p className="text-xs text-gray-500">at {predictionStats.peakHour}:00</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-400">Model</span>
                        <Zap className="h-4 w-4 text-yellow-400" />
                    </div>
                    <div className="text-xl font-bold text-white capitalize">
                        {predictions?.model?.replace('_', ' ') ?? 'Loading...'}
                    </div>
                    <p className="text-xs text-gray-500">Rust Engine</p>
                </GlassCard>
            </div>

            {/* Predictions Chart */}
            <GlassCard className="p-4">
                <div className="flex items-center gap-3 mb-4">
                    <LineChart className="h-5 w-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-white">24-Hour Traffic Prediction</h3>
                    <Badge variant="info">Holt-Winters</Badge>
                </div>

                {/* Simple bar chart */}
                <div className="flex items-end gap-1 h-48">
                    {predictions?.predictions.map((pred, idx) => {
                        const maxFlow = predictionStats.peak || 1;
                        const height = (pred.predicted_flows / maxFlow) * 100;
                        const isCurrentHour = pred.hours_ahead === 0;

                        return (
                            <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                                <div
                                    className={`w-full rounded-t transition-all ${isCurrentHour
                                        ? 'bg-purple-500'
                                        : pred.confidence > 0.8
                                            ? 'bg-blue-500'
                                            : pred.confidence > 0.6
                                                ? 'bg-blue-400'
                                                : 'bg-blue-300'
                                        }`}
                                    style={{ height: `${height}%` }}
                                    title={`${pred.target_hour}:00 - ${pred.predicted_flows.toLocaleString()} flows (${(pred.confidence * 100).toFixed(0)}% conf)`}
                                />
                                {idx % 3 === 0 && (
                                    <span className="text-xs text-gray-500">{pred.target_hour}h</span>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex justify-between mt-4 text-sm text-gray-400">
                    <span>Avg: {predictionStats.avg.toLocaleString()} flows/hr</span>
                    <div className="flex gap-4">
                        <span className="flex items-center gap-1">
                            <div className="w-3 h-3 rounded bg-blue-500" /> High confidence
                        </span>
                        <span className="flex items-center gap-1">
                            <div className="w-3 h-3 rounded bg-blue-300" /> Lower confidence
                        </span>
                        <span className="flex items-center gap-1">
                            <div className="w-3 h-3 rounded bg-purple-500" /> Current
                        </span>
                    </div>
                </div>
            </GlassCard>

            {/* Two Column Layout */}
            <div className="grid gap-4 md:grid-cols-2">
                {/* Anomalies */}
                <GlassCard className="p-4">
                    <div className="flex items-center gap-3 mb-4">
                        <AlertTriangle className="h-5 w-5 text-orange-400" />
                        <h3 className="text-lg font-semibold text-white">Recent Anomalies</h3>
                    </div>

                    <div className="space-y-3 max-h-80 overflow-y-auto">
                        {security?.anomalies.length === 0 ? (
                            <p className="text-gray-500 text-center py-4">No anomalies detected</p>
                        ) : (
                            security?.anomalies.map((anomaly: AnomalyEvent) => (
                                <div
                                    key={anomaly.id}
                                    className="p-3 rounded-lg bg-white/5 border-l-2"
                                    style={{
                                        borderColor: anomaly.severity === 'critical' ? '#ef4444'
                                            : anomaly.severity === 'high' ? '#f97316'
                                                : anomaly.severity === 'medium' ? '#eab308'
                                                    : '#3b82f6'
                                    }}
                                >
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <Badge variant={aiService.getSeverityVariant(anomaly.severity)}>
                                                    {anomaly.severity}
                                                </Badge>
                                                <span className="text-sm text-white">{anomaly.type}</span>
                                            </div>
                                            <p className="text-sm text-gray-400 mt-1">{anomaly.description}</p>
                                            <p className="text-xs text-gray-500 mt-1">
                                                {anomaly.affected_entity}
                                            </p>
                                        </div>
                                        <span className="text-xs text-gray-500">
                                            {aiService.formatConfidence(anomaly.confidence_score)}
                                        </span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </GlassCard>

                {/* Seasonal Factors */}
                <GlassCard className="p-4">
                    <div className="flex items-center gap-3 mb-4">
                        <Clock className="h-5 w-5 text-green-400" />
                        <h3 className="text-lg font-semibold text-white">Hourly Traffic Pattern</h3>
                    </div>

                    <div className="grid grid-cols-6 gap-2">
                        {predictions?.seasonal_factors.map((factor, hour) => {
                            const intensity = Math.min(1, factor);
                            const bg = `rgba(59, 130, 246, ${intensity})`;

                            return (
                                <div
                                    key={hour}
                                    className="aspect-square rounded flex items-center justify-center text-xs font-mono"
                                    style={{ backgroundColor: bg }}
                                    title={`${hour}:00 - ${(factor * 100).toFixed(0)}%`}
                                >
                                    {hour}
                                </div>
                            );
                        })}
                    </div>

                    <div className="flex justify-between mt-4 text-sm text-gray-400">
                        <span className="flex items-center gap-2">
                            <div className="w-4 h-4 rounded" style={{ backgroundColor: 'rgba(59, 130, 246, 0.2)' }} />
                            Low
                        </span>
                        <span className="flex items-center gap-2">
                            <div className="w-4 h-4 rounded" style={{ backgroundColor: 'rgba(59, 130, 246, 0.6)' }} />
                            Medium
                        </span>
                        <span className="flex items-center gap-2">
                            <div className="w-4 h-4 rounded" style={{ backgroundColor: 'rgba(59, 130, 246, 1)' }} />
                            High
                        </span>
                    </div>
                </GlassCard>
            </div>

            {/* System Status */}
            <GlassCard className="p-4">
                <div className="flex items-center gap-3 mb-4">
                    <Target className="h-5 w-5 text-purple-400" />
                    <h3 className="text-lg font-semibold text-white">AI System Status</h3>
                </div>

                <div className="grid grid-cols-4 gap-4">
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                        <div className="text-2xl font-bold text-green-400">✓</div>
                        <p className="text-sm text-gray-400">EWMA Baseline</p>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                        <div className="text-2xl font-bold text-green-400">✓</div>
                        <p className="text-sm text-gray-400">Holt-Winters</p>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                        <div className="text-2xl font-bold text-green-400">✓</div>
                        <p className="text-sm text-gray-400">Z-Score Detection</p>
                    </div>
                    <div className="p-3 rounded-lg bg-white/5 text-center">
                        <div className={`text-2xl font-bold ${predictions?.model === 'mock_fallback' ? 'text-blue-400' : 'text-green-400'}`}>
                            {predictions?.model === 'mock_fallback' ? '⟳' : '✓'}
                        </div>
                        <p className="text-sm text-gray-400">{predictions?.model === 'mock_fallback' ? 'Learning Mode' : 'Rust Engine'}</p>
                    </div>
                </div>
            </GlassCard>
        </div>
    );
}
