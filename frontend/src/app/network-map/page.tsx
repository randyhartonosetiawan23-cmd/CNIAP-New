'use client';

import { GlassCard } from '@/components/ui/GlassCard';
import { Loader2, Globe } from 'lucide-react';
import React, { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { FeatureGuard } from '@/components/FeatureGuard';

const NetworkMap = dynamic(() => import('@/components/features/map/NetworkMap'), {
    ssr: false,
    loading: () => <div className="flex h-[600px] items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>,
});

export default function NetworkMapPage() {
    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-white">Interactive Map</h1>
                    <p className="text-gray-400 mt-1">Geographical view of network layout and fiber connections</p>
                </div>
            </div>

            {/* Main Content */}
            <GlassCard className="h-[calc(100vh-160px)] p-1 overflow-hidden relative">
                <FeatureGuard feature="ui.geo_map" fallback={
                    <div className="flex flex-col items-center justify-center h-full text-center p-8 border border-dashed border-white/10 rounded-xl bg-white/5">
                        <Globe className="w-12 h-12 text-gray-500 mb-4" />
                        <h3 className="text-lg font-medium text-white">Map Visualization Disabled</h3>
                    </div>
                }>
                    <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="animate-spin" /></div>}>
                        <NetworkMap />
                    </Suspense>
                </FeatureGuard>
            </GlassCard>
        </div>
    );
}
