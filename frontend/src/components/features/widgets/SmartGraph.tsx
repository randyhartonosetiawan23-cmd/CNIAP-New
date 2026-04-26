import React, { useRef } from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from '@/components/ui/Card';
import { Loader2, Sparkles, AlertTriangle, Zap, RefreshCw } from 'lucide-react';

export interface AIContext {
    anomalyDetected: boolean;
    message: string;
    level: 'info' | 'warning' | 'critical';
    confidence: number;
}

export interface SmartGraphProps {
    title: string;
    options: Record<string, unknown>;
    height?: string;
    loading?: boolean;
    aiContext?: AIContext;
    onRefresh?: () => void;
}

export function SmartGraph({ title, options, height = "300px", loading = false, aiContext, onRefresh }: SmartGraphProps) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chartRef = useRef<any>(null);

    // AI Glow Effect based on status
    const glowColor = aiContext?.anomalyDetected
        ? aiContext.level === 'critical' ? 'shadow-[0_0_30px_-5px_rgba(244,63,94,0.3)] border-[rgba(244,63,94,0.3)]'
            : 'shadow-[0_0_30px_-5px_rgba(251,191,36,0.3)] border-amber-400/30'
        : '';


    return (
        <Card className={`p-1 relative overflow-hidden transition-all duration-500 ${glowColor}`}>
            {/* Header */}
            <div className="absolute top-4 left-4 z-10 flex items-center justify-between pointer-events-none w-[calc(100%-32px)]">
                <div>
                    <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wider flex items-center gap-2">
                        {title}
                        {loading && <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />}
                    </h3>
                </div>

                <div className="flex items-center gap-2 pointer-events-auto">
                    {/* Refresh Button */}
                    {onRefresh && (
                        <button
                            onClick={onRefresh}
                            className="p-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] text-gray-400 hover:text-white transition-colors"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                    )}

                    {/* AI Badge */}
                    {aiContext && (
                        <div className={`
                            flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-md border animate-fade-in
                            ${aiContext.anomalyDetected
                                ? aiContext.level === 'critical' ? 'bg-[rgba(244,63,94,0.1)] border-[rgba(244,63,94,0.3)] text-rose-400'
                                    : 'bg-amber-400/10 border-amber-400/30 text-amber-400'
                                : 'bg-[rgba(79,70,229,0.1)] border-[rgba(79,70,229,0.3)] text-indigo-300'}
                        `}>
                            {aiContext.anomalyDetected ? <AlertTriangle className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                            <span className="text-xs font-medium font-mono">{aiContext.confidence}% AI Confidence</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Chart Area */}
            <div className="w-full h-full pt-10 px-2 pb-2">
                <ReactECharts
                    ref={chartRef}
                    option={{
                        ...(options as object),
                        backgroundColor: 'transparent',
                        textStyle: { fontFamily: 'Inter, sans-serif' },
                        grid: { ...((options as Record<string, unknown>).grid as object || {}), top: 40, bottom: 20, left: 20, right: 20, containLabel: true }
                    }}
                    style={{ height: height, width: '100%' }}
                    theme="dark" // assuming dark theme
                    notMerge={true}
                    lazyUpdate={true}
                />
            </div>

            {/* AI Insight Overlay (Bottom) */}
            {aiContext && (
                <div className="absolute bottom-4 left-4 right-4 pointer-events-none">
                    <div className={`
                        p-3 rounded-lg backdrop-blur-xl border flex items-start gap-3 pointer-events-auto
                        ${aiContext.anomalyDetected
                            ? 'bg-[rgba(0,0,0,0.6)] border-[rgba(255,255,255,0.1)]'
                            : 'bg-[rgba(79,70,229,0.3)] border-[rgba(79,70,229,0.2)]'}
                    `}>
                        <div className={`mt-0.5 p-1 rounded-md ${aiContext.anomalyDetected ? 'bg-[rgba(244,63,94,0.2)] text-rose-400' : 'bg-[rgba(79,70,229,0.2)] text-indigo-400'}`}>
                            <Zap className="w-4 h-4" />
                        </div>
                        <div>
                            <p className="text-sm text-gray-200 leading-snug">
                                {aiContext.message}
                            </p>
                            {aiContext.anomalyDetected && (
                                <button className="mt-2 text-xs text-rose-400 hover:text-rose-300 underline underline-offset-2 flex items-center gap-1 transition-colors">
                                    View Root Cause Analysis &rarr;
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </Card>
    );
}
