'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Hotspot Live Session Orchestrator
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Standardized session management for Hotspot users using the unified 
 * SessionMonitor core.
 */

import React from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';
import { RefreshCw, ShieldAlert, Wifi } from 'lucide-react';
import { motion } from 'framer-motion';
import { useActiveSessions } from '@/hooks/useActiveSessions';

export default function HotspotSessionsPage() {
    const { refresh, loading } = useActiveSessions();

    return (
        <PageContainer>
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
            >
                <PageHeader
                    title="Live Hotspot Monitor"
                    subtitle="Real-time session orchestration and bandwidth control for active wireless users."
                    icon={Wifi}
                    actions={
                        <Button variant="outline" onClick={refresh} isLoading={loading}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Sync Engine
                        </Button>
                    }
                />

                <SessionMonitor title="Active Hotspot Connections" />
                
                <div className="flex items-center gap-2 p-4 rounded-xl bg-warning/5 border border-warning/20">
                    <ShieldAlert className="w-5 h-5 text-warning" />
                    <p className="text-xs text-warning/80 font-medium">
                        CoA (Change of Authorization) actions are performed in real-time. Disconnecting a session will force the user to re-authenticate at the captive portal.
                    </p>
                </div>
            </motion.div>
        </PageContainer>
    );
}
