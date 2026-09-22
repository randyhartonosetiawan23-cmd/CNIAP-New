// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the topology export action to the shared neutral control treatment.
// REASON  : The action added a cyan glow over the shared Button variant, creating an inconsistent visual hierarchy.
// IMPACT  : Topology export action presentation only; map loading and export behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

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
import { lazy as dynamic } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { PageContainer } from '@/components/ui/PageContainer';
import { Card } from '@/components/ui/Card';
import { Loader2, Share2, Network } from '@/lib/icons';
import { Button } from '@/components/ui/Button';

const TopologyMapV2 = dynamic(() => import('@/components/features/topology/TopologyMapV2'));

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
  <Button type="button" variant="default" size="sm" className="border border-border-strong bg-action-primary text-action-primary-foreground hover:bg-action-primary/90 shadow-none">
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
