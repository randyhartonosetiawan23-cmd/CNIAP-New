'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Active Operations Control
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Real-time operational control for all RADIUS accounting sessions.
 * Consolidated architecture using the unified SessionMonitor core.
 *
 * @module pages/radius/sessions
 * @author CNIAP Team
 */

import React from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/TabsRadix';
import { SessionMonitor } from '@/components/features/radius/SessionMonitor';
import { CoAAuditLog } from '@/components/features/radius/CoAAuditLog';
import { SessionExplorerPanel } from '@/components/features/radius/SessionExplorerPanel';
import { Download, RefreshCw, Shield, LayoutGrid, Activity, History } from 'lucide-react';
import { useActiveSessions } from '@/hooks/useActiveSessions';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { reconcileStaleSessions } from '@/services/radiusApi';
import exportService from '@/services/exportApi';

export default function SessionsPage() {
    const { refresh, loading } = useActiveSessions();
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    const handleCleanup = () => {
        confirmAction({
            title: "Reconcile Sessions?",
            message: "Close sessions with no activity for >60 minutes. This will terminate stale connections.",
            type: 'warning',
            confirmLabel: 'Reconcile',
            onConfirm: async () => {
                try {
                    const res = await reconcileStaleSessions(60);
                    showSuccess('Cleanup Complete', `Processed ${res.data.count} stale sessions.`);
                    refresh();
                } catch (err) {
                    showError('Cleanup Failed', (err as Error).message);
                }
            }
        });
    };

    const handleExport = async () => {
        try {
            await exportService.exportSessions({ format: 'csv', activeOnly: true });
            showSuccess('Export Started', 'Active sessions CSV is being generated.');
        } catch {
            showError('Export Failed', 'Session export encountered an engine error.');
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Active Sessions"
                subtitle="Live orchestration and forensic audit for all network connections."
                actions={
                    <div className="flex items-center gap-3">
                        <Button variant="outline" size="sm" onClick={handleExport}>
                            <Download className="w-4 h-4 mr-2" /> Export
                        </Button>
                        <Button variant="secondary" size="sm" onClick={handleCleanup}>
                            <Shield className="w-4 h-4 mr-2" /> Cleanup
                        </Button>
                        <Button variant="default" size="sm" onClick={refresh} isLoading={loading}>
                            <RefreshCw className="w-4 h-4 mr-2" /> Refresh
                        </Button>
                    </div>
                }
            />

            <Tabs defaultValue="operations" className="w-full space-y-6">
                <TabsList className="bg-surface-subtle/20 p-1 border border-white/5 rounded-xl">
                    <TabsTrigger value="operations" className="gap-2">
                        <Activity className="w-3.5 h-3.5" /> Operations
                    </TabsTrigger>
                    <TabsTrigger value="explorer" className="gap-2">
                        <LayoutGrid className="w-3.5 h-3.5" /> Explorer
                    </TabsTrigger>
                    <TabsTrigger value="coa-audit" className="gap-2">
                        <History className="w-3.5 h-3.5" /> Audit Log
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="operations" className="outline-none">
                    <SessionMonitor />
                </TabsContent>

                <TabsContent value="explorer" className="outline-none">
                    <SessionExplorerPanel />
                </TabsContent>

                <TabsContent value="coa-audit" className="outline-none">
                    <CoAAuditLog />
                </TabsContent>
            </Tabs>
        </PageContainer>
    );
}
