"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button"; // Use standard Button
import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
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
    Lightbulb,
    CheckCircle,
    Play,
    XCircle,
    LayoutGrid,
} from "lucide-react";
import type { PredictionResponse, SecurityPosture, AnomalyEvent, Recommendation, RecommendationSummary } from "@/services/aiApi";
import aiService from "@/services/aiApi";

export default function AIPage() {
    const [predictions, setPredictions] = useState<PredictionResponse | null>(null);
    const [security, setSecurity] = useState<SecurityPosture | null>(null);
    const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
    const [recSummary, setRecSummary] = useState<RecommendationSummary | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
    const [error, setError] = useState<string | null>(null);

    // Load data
    const loadData = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [pred, sec, recs, recSum] = await Promise.all([
                aiService.getPredictions(),
                aiService.getSecurityPosture(),
                aiService.getRecommendations({ limit: 10 }),
                aiService.getRecommendationsSummary(),
            ]);
            setPredictions(pred);
            setSecurity(sec);
            setRecommendations(recs);
            setRecSummary(recSum);
            setLastRefresh(new Date());
        } catch (err: unknown) {
            const errMsg = err instanceof Error ? err.message : "Failed to connect to AI Engine";
            console.error("Failed to load AI data:", err);
            setError(errMsg);
        } finally {
            setIsLoading(false);
        }
    };

    // Handle recommendation status update
    const handleUpdateStatus = async (id: string, newStatus: string) => {
        const success = await aiService.updateRecommendationStatus(id, newStatus);
        if (success) {
            // Refresh recommendations
            const recs = await aiService.getRecommendations({ limit: 10 });
            setRecommendations(recs);
            const recSum = await aiService.getRecommendationsSummary();
            setRecSummary(recSum);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void loadData();
        }, 0);
        // Auto-refresh every 5 minutes
        const interval = setInterval(() => {
            void loadData();
        }, 5 * 60 * 1000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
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

    if (error) {
        return (
            <div className="flex-1 p-6 flex items-center justify-center flex-col gap-4">
                <AlertTriangle className="h-12 w-12 text-red-500" />
                <h2 className="text-xl font-bold text-white">AI Engine Connection Failed</h2>
                <p className="text-gray-400">{error}</p>
                <Button variant="default" onClick={loadData}>Retry Connection</Button>
            </div>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="AI Intelligence"
                subtitle="Predictive analytics, anomaly detection, and insights"
                icon={Brain}
                breadcrumbs={[{ label: 'AI' }]}
                actions={
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-foreground-muted">
                            Updated: {lastRefresh.toLocaleTimeString()}
                        </span>
                        <Button
                            variant="secondary"
                            leftIcon={<RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />}
                            onClick={loadData}
                            isLoading={isLoading}
                            className="bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.05)] backdrop-blur-md hover:bg-[rgba(255,255,255,0.1)] transition-all duration-300"
                        >
                            Refresh
                        </Button>
                    </div>
                }
            />

            {/* Top Stats */}
            <div className="grid gap-4 md:grid-cols-4">
                <Card className="p-5 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:bg-white/[0.05] transition-all duration-300 group">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-black text-primary uppercase tracking-widest">Risk Score</span>
                        <Shield className={`h-4 w-4 ${riskLevel.color} group-hover:scale-110 transition-transform`} />
                    </div>
                    <div className={`text-4xl font-black mb-2 ${riskLevel.color}`}>
                        {security?.risk_score ?? 0}
                    </div>
                    <Badge variant={riskLevel.variant} className="font-bold">{riskLevel.label}</Badge>
                </Card>

                <Card className="p-5 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:bg-white/[0.05] transition-all duration-300 group">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-black text-orange-400 uppercase tracking-widest">Active Threats</span>
                        <AlertTriangle className="h-4 w-4 text-orange-400 group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="text-4xl font-black text-white mb-2">
                        {security?.active_threats ?? 0}
                    </div>
                    <p className="text-[10px] font-medium text-gray-500 uppercase">Requiring attention</p>
                </Card>

                <Card className="p-5 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:bg-white/[0.05] transition-all duration-300 group">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Predicted Peak</span>
                        <TrendingUp className="h-4 w-4 text-blue-400 group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="text-4xl font-black text-white mb-2">
                        {predictionStats.peak?.toLocaleString() || 0}
                    </div>
                    <p className="text-[10px] font-medium text-gray-500 uppercase tracking-tight">at {predictionStats.peakHour}:00</p>
                </Card>

                <Card className="p-5 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] hover:bg-white/[0.05] transition-all duration-300 group">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-[10px] font-black text-yellow-400 uppercase tracking-widest">Model</span>
                        <Zap className="h-4 w-4 text-yellow-400 group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="text-2xl font-black text-white mb-2 capitalize truncate">
                        {predictions?.model?.replace('_', ' ') ?? 'Loading...'}
                    </div>
                    <p className="text-[10px] font-medium text-gray-500 uppercase">Rust Engine Core</p>
                </Card>
            </div>

            {/* Predictions Chart */}
            <Card className="p-6 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] overflow-hidden relative">
                <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none">
                    <LineChart className="w-64 h-64 text-primary" />
                </div>
                
                <div className="flex items-center justify-between mb-6 relative z-10">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center border border-blue-500/20">
                            <LineChart className="h-5 w-5 text-blue-400" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase tracking-tight">24-Hour Traffic Prediction</h3>
                            <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">ML-Model: Holt-Winters Seasonal</p>
                        </div>
                    </div>
                    <Badge variant="info" className="px-3 py-1 font-black">PREDICTIVE MODE</Badge>
                </div>

                {/* Refined Bar Visualization */}
                <div className="flex items-end gap-1.5 h-56 relative z-10 px-2">
                    {predictions?.predictions.map((pred, idx) => {
                        const maxFlow = predictionStats.peak || 1;
                        const height = (pred.predicted_flows / maxFlow) * 100;
                        const isCurrentHour = pred.hours_ahead === 0;

                        return (
                            <div key={idx} className="flex-1 flex flex-col items-center gap-2 group/bar">
                                <div className="relative w-full flex flex-col items-center justify-end h-full">
                                    <motion.div
                                        initial={{ height: 0 }}
                                        animate={{ height: `${height}%` }}
                                        transition={{ duration: 1, delay: idx * 0.02, ease: "circOut" }}
                                        className={`w-full rounded-t-lg transition-all duration-500 relative overflow-hidden ${isCurrentHour
                                            ? 'bg-gradient-to-t from-purple-600 to-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.4)]'
                                            : pred.confidence > 0.8
                                                ? 'bg-gradient-to-t from-[rgba(6,182,212,0.8)] to-[rgba(6,182,212,0.4)] shadow-[0_0_10px_rgba(59,130,246,0.2)]'
                                                : pred.confidence > 0.6
                                                    ? 'bg-gradient-to-t from-blue-400/60 to-blue-400/30'
                                                    : 'bg-gradient-to-t from-blue-300/40 to-blue-300/20'
                                            } group-hover/bar:scale-x-110 group-hover/bar:brightness-125`}
                                    />
                                </div>
                                {idx % 3 === 0 && (
                                    <span className="text-[10px] font-black text-gray-500 group-hover/bar:text-white transition-colors tracking-tighter">{pred.target_hour}h</span>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="flex justify-between mt-6 text-[10px] font-black text-gray-500 uppercase tracking-widest relative z-10">
                    <span>Avg: {predictionStats.avg?.toLocaleString() || 0} flows/hr</span>
                    <div className="flex gap-6">
                        <span className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" /> High confidence
                        </span>
                        <span className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-300" /> Lower confidence
                        </span>
                        <span className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.5)]" /> Current
                        </span>
                    </div>
                </div>
            </Card>

            {/* Two Column Layout */}
            <div className="grid gap-4 md:grid-cols-2">
                {/* Anomalies */}
                <Card className="p-6 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] h-full">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center border border-orange-500/20">
                            <AlertTriangle className="h-5 w-5 text-orange-400" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase tracking-tight">Recent Anomalies</h3>
                            <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">Real-time Z-Score Detection</p>
                        </div>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                        {security?.anomalies.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-gray-500 opacity-[0.5]">
                                <CheckCircle className="w-12 h-12 mb-3" />
                                <p className="font-bold uppercase tracking-widest text-xs">No anomalies detected</p>
                            </div>
                        ) : (
                            security?.anomalies.map((anomaly: AnomalyEvent, idx: number) => (
                                <motion.div
                                    key={anomaly.id}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: idx * 0.05 }}
                                    className="p-4 rounded-xl bg-white/[0.02] border border-[rgba(255,255,255,0.05)] hover:bg-white/[0.05] transition-all duration-300 group/item relative overflow-hidden"
                                >
                                    <div 
                                        className="absolute left-0 top-0 bottom-0 w-1 shadow-[2px_0_10px_rgba(0,0,0,0.3)]" 
                                        style={{
                                            backgroundColor: anomaly.severity === 'critical' ? '#ef4444'
                                                : anomaly.severity === 'high' ? '#f97316'
                                                    : anomaly.severity === 'medium' ? '#eab308'
                                                        : '#3b82f6'
                                        }}
                                    />
                                    <div className="flex items-start justify-between relative z-10">
                                        <div className="flex-1">
                                            <div className="flex items-center gap-2 mb-2">
                                                <Badge variant={aiService.getSeverityVariant(anomaly.severity)} className="font-black uppercase text-[9px] px-2">
                                                    {anomaly.severity}
                                                </Badge>
                                                <span className="text-xs font-black text-white uppercase tracking-wider">{anomaly.type}</span>
                                            </div>
                                            <p className="text-sm text-gray-400 leading-relaxed font-medium">{anomaly.description}</p>
                                            <div className="flex items-center gap-3 mt-3">
                                                <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                                                    <Target className="w-3 h-3 text-primary" />
                                                    <span className="text-[10px] font-bold text-gray-300 uppercase">{anomaly.affected_entity}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="text-[10px] font-black text-gray-500 uppercase mb-1">Confidence</div>
                                            <div className="text-sm font-black text-white">
                                                {aiService.formatConfidence(anomaly.confidence_score)}
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            ))
                        )}
                    </div>
                </Card>

                {/* Seasonal Factors */}
                <Card className="p-6 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] h-full relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none">
                        <LayoutGrid className="w-64 h-64 text-green-500" />
                    </div>
                    <div className="flex items-center gap-3 mb-6 relative z-10">
                        <div className="w-10 h-10 rounded-xl bg-green-500/20 flex items-center justify-center border border-green-500/20">
                            <Clock className="h-5 w-5 text-green-400" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase tracking-tight">Hourly Traffic Pattern</h3>
                            <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">Seasonal Component Analysis</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-8 sm:grid-cols-12 md:grid-cols-6 lg:grid-cols-8 gap-2 relative z-10">
                        {predictions?.seasonal_factors.map((factor, hour) => {
                            const intensity = Math.min(1, factor);
                            const bg = `rgba(59, 130, 246, ${intensity})`;

                            return (
                                <motion.div
                                    key={hour}
                                    initial={{ opacity: 0, scale: 0.8 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ delay: hour * 0.02 }}
                                    className="aspect-square rounded-lg flex items-center justify-center text-[10px] font-black border border-[rgba(255,255,255,0.05)] transition-all hover:scale-110 hover:z-20 cursor-help group/cell"
                                    style={{ 
                                        backgroundColor: bg,
                                        boxShadow: factor > 0.8 ? `0 0 10px ${bg}` : 'none'
                                    }}
                                    title={`${hour}:00 - ${(factor * 100).toFixed(0)}% intensity`}
                                >
                                    <span className={factor > 0.6 ? 'text-white' : 'text-[rgba(255,255,255,0.4)]'}>{hour}</span>
                                </motion.div>
                            );
                        })}
                    </div>

                    <div className="flex justify-between mt-8 text-[10px] font-black text-gray-500 uppercase tracking-widest relative z-10">
                        <span className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded bg-blue-500/20 border border-[rgba(255,255,255,0.05)]" /> Low
                        </span>
                        <span className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded bg-blue-500/60" /> Medium
                        </span>
                        <span className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" /> High
                        </span>
                    </div>
                </Card>
            </div>

            {/* AI Recommendations */}
            <Card className="p-6 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)] relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-[0.03] pointer-events-none">
                    <Lightbulb className="w-64 h-64 text-amber-500" />
                </div>
                
                <div className="flex items-center justify-between mb-6 relative z-10">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center border border-amber-500/20">
                            <Lightbulb className="h-5 w-5 text-amber-400" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-white uppercase tracking-tight">AI Recommendations</h3>
                            <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">Intelligent Optimization Engine</p>
                        </div>
                        {recSummary && recSummary.critical_count > 0 && (
                            <Badge variant="destructive" className="animate-pulse px-3 py-1 font-black uppercase text-[10px] tracking-widest ml-2">
                                {recSummary.critical_count} Critical
                            </Badge>
                        )}
                    </div>
                    {recSummary && (
                        <div className="flex gap-6 text-[10px] font-black text-gray-500 uppercase tracking-widest">
                            <span>Total <span className="text-white ml-1">{recSummary.total}</span></span>
                            <span>Pending <span className="text-amber-400 ml-1">{recSummary.pending_count}</span></span>
                        </div>
                    )}
                </div>

                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                    {recommendations.length === 0 ? (
                        <div className="text-center py-8 text-gray-500">
                            <Lightbulb className="h-10 w-10 mx-auto mb-2 opacity-[0.3]" />
                            <p>No active recommendations</p>
                            <p className="text-xs">AI will generate recommendations based on system analysis</p>
                        </div>
                    ) : (
                        recommendations.map((rec) => (
                            <div
                                key={rec.id}
                                className={`p-4 rounded-lg bg-[rgba(255,255,255,0.05)] border-l-3 transition-all hover:bg-[rgba(255,255,255,0.1)] ${rec.priority === 'critical' ? 'border-red-500' :
                                    rec.priority === 'high' ? 'border-orange-500' :
                                        rec.priority === 'medium' ? 'border-yellow-500' : 'border-blue-500'
                                    }`}
                            >
                                <div className="flex items-start justify-between gap-4">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-3 mb-2">
                                            <Badge variant={aiService.getPriorityVariant(rec.priority)} className="font-black uppercase text-[9px] px-2 tracking-widest">
                                                {rec.priority}
                                            </Badge>
                                            <Badge variant="muted" className="capitalize text-[10px] font-bold px-2 py-0.5 border border-[rgba(255,255,255,0.05)] bg-[rgba(0,0,0,0.2)] text-gray-300">
                                                {rec.category}
                                            </Badge>
                                            <div className="flex items-center gap-1.5 ml-auto">
                                                <div className={`w-2 h-2 rounded-full ${rec.status === 'completed' ? 'bg-green-500' : 'bg-amber-500'}`} />
                                                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">
                                                    {aiService.formatStatus(rec.status)}
                                                </span>
                                            </div>
                                        </div>
                                        <h4 className="text-white font-black text-lg leading-tight mb-2">{rec.title}</h4>
                                        <p className="text-sm text-gray-400 leading-relaxed font-medium mb-3">{rec.description}</p>

                                        {rec.action_steps.length > 0 && (
                                            <div className="flex items-center gap-2 mt-4 text-[10px] font-black text-gray-500 uppercase tracking-widest">
                                                <Play className="w-3 h-3 text-primary" />
                                                {rec.action_steps.length} Action steps generated
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-2 relative z-10 pl-4 border-l border-[rgba(255,255,255,0.05)]">
                                        {rec.status === 'new' && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleUpdateStatus(rec.id, 'acknowledged')}
                                                className="hover:bg-blue-500/20 text-blue-400 px-3 h-9"
                                            >
                                                <CheckCircle className="h-4 w-4 mr-2" /> Acknowledge
                                            </Button>
                                        )}
                                        {(rec.status === 'new' || rec.status === 'acknowledged') && (
                                            <Button
                                                variant="default"
                                                size="sm"
                                                onClick={() => handleUpdateStatus(rec.id, 'in_progress')}
                                                className="bg-green-600/20 border border-green-500/20 text-green-400 hover:bg-green-600 hover:text-white px-3 h-9"
                                            >
                                                <Play className="h-4 w-4 mr-2" /> Start Action
                                            </Button>
                                        )}
                                        {rec.status === 'in_progress' && (
                                            <Button
                                                variant="default"
                                                size="sm"
                                                onClick={() => handleUpdateStatus(rec.id, 'completed')}
                                                className="bg-[rgba(16,185,129,0.2)] border border-[rgba(16,185,129,0.2)] text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 h-9"
                                            >
                                                <CheckCircle className="h-4 w-4 mr-2" /> Complete
                                            </Button>
                                        )}
                                        {rec.status !== 'completed' && rec.status !== 'dismissed' && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleUpdateStatus(rec.id, 'dismissed')}
                                                className="hover:bg-red-500/10 text-gray-500 hover:text-red-400 px-3 h-9"
                                            >
                                                <XCircle className="h-4 w-4 mr-2" /> Dismiss
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </Card>

            {/* System Status */}
            <Card className="p-6 bg-white/[0.03] backdrop-blur-md border-[rgba(255,255,255,0.05)]">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center border border-purple-500/20">
                        <Target className="h-5 w-5 text-purple-400" />
                    </div>
                    <div>
                        <h3 className="text-xl font-black text-white uppercase tracking-tight">AI System Status</h3>
                        <p className="text-[10px] text-gray-500 uppercase font-black tracking-widest">Active Intelligence Pipelines</p>
                    </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                        { label: 'EWMA Baseline', icon: '✓', status: 'active' },
                        { label: 'Holt-Winters', icon: '✓', status: 'active' },
                        { label: 'Z-Score Detection', icon: '✓', status: 'active' },
                        { 
                            label: predictions?.model === 'mock_fallback' ? 'Learning Mode' : 'Rust Engine', 
                            icon: predictions?.model === 'mock_fallback' ? '⟳' : '✓',
                            status: predictions?.model === 'mock_fallback' ? 'warning' : 'active'
                        }
                    ].map((item, idx) => (
                        <div key={idx} className="p-4 rounded-xl bg-white/[0.02] border border-[rgba(255,255,255,0.05)] flex flex-col items-center justify-center text-center group hover:bg-white/[0.05] transition-all duration-300">
                            <div className={`text-2xl font-black mb-1 ${item.status === 'warning' ? 'text-blue-400 animate-spin-slow' : 'text-green-400'}`}>
                                {item.icon}
                            </div>
                            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest group-hover:text-white transition-colors">{item.label}</p>
                        </div>
                    ))}
                </div>
            </Card>
        </PageContainer>
    );
}
