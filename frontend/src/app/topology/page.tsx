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
import { PageHeader } from '@/components/layout/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { Card } from '@/components/ui/Card';
import { Loader2, Share2, Network } from 'lucide-react';
import { Button } from '@/components/ui/Button';

const TopologyMapV2 = dynamic(() => import('@/components/features/topology/TopologyMapV2'), { ssr: false });

export default function TopologyPage() {
    return (
        <PageContainer fullWidth className="h-[calc(100vh-64px)] space-y-6 flex flex-col">
            <PageHeader
                title="Network Topology"
                subtitle="Live force-directed graph of network infrastructure with real-time Zabbix states."
                icon={Network}
                breadcrumbs={[
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Topology" }
                ]}
                actions={
                    <Button variant="default" size="sm" className="shadow-lg shadow-[rgba(6,182,212,0.2)]">
                        <Share2 className="w-4 h-4 mr-2" />
                        Export Map
                    </Button>
                }
            />

            <div className="flex-1 min-h-0 relative">
                <Card className="absolute inset-0 p-0 overflow-hidden border-[rgba(255,255,255,0.05)] bg-[#020617]/50 backdrop-blur-3xl">
                    <Suspense fallback={<div className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}>
                        <TopologyMapV2 />
                    </Suspense>
                </Card>
            </div>
        </PageContainer>
    );
}
