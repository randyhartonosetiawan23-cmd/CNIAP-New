'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Network Topology
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Interactive network topology visualization with:
 * - Force-directed graph layout
 * - Real-time Zabbix host status
 * - Device risk scoring
 * - Export capabilities
 * 
 * @module pages/topology
 * @author CNIAP Team
 */

import React, { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { PageContainer, PageHeader } from '@/components/ui/PageContainer';
import { GlassCard } from '@/components/ui/GlassCard';
import { Loader2 } from 'lucide-react';
import { GlassButton } from '@/components/ui/GlassButton';

const TopologyMapV2 = dynamic(() => import('@/components/features/topology/TopologyMapV2'), { ssr: false });

export default function TopologyPage() {
    return (
        <PageContainer fullWidth className="h-[calc(100vh-100px)]">
            <PageHeader
                title="Network Topology"
                description="Live force-directed graph of network infrastructure with real-time Zabbix states."
                actions={
                    <GlassButton variant="primary" size="sm">Export Map</GlassButton>
                }
            />

            <div className="flex-1 min-h-0 h-full">
                <GlassCard className="h-full w-full p-0 overflow-hidden border-none shadow-none bg-transparent">
                    <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}>
                        <TopologyMapV2 />
                    </Suspense>
                </GlassCard>
            </div>
        </PageContainer>
    );
}
