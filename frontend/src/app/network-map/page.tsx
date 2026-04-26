'use client';

import { PageHeader } from '@/components/layout/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';

import { Card } from '@/components/ui/Card';
import { Loader2, Globe } from 'lucide-react';
import React, { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { FeatureGuard } from '@/components/features/auth/FeatureGuard';

const NetworkMap = dynamic(() => import('@/components/features/map/NetworkMap'), {
    ssr: false,
    loading: () => <div className="flex h-150 items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>,
});

export default function NetworkMapPage() {
    return (
        <PageContainer fullWidth className="space-y-6">
            <PageHeader
                title="Interactive Map"
                subtitle="Geographical view of network layout and fiber connections"
                breadcrumbs={[
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Network Map" }
                ]}
            />

            {/* Main Content */}
            <Card className="h-[calc(100vh-160px)] p-1 overflow-hidden relative">
                <FeatureGuard feature="ui.geo_map" fallback={
                    <div className="flex flex-col items-center justify-center h-full text-center p-8 border border-dashed border-[rgba(255,255,255,0.1)] rounded-xl bg-surface/30">
                        <Globe className="w-12 h-12 text-muted-foreground mb-4" />
                        <h3 className="text-lg font-medium text-foreground">Map Visualization Disabled</h3>
                    </div>
                }>
                    <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="animate-spin" /></div>}>
                        <NetworkMap />
                    </Suspense>
                </FeatureGuard>
            </Card>
        </PageContainer>
    );
}
