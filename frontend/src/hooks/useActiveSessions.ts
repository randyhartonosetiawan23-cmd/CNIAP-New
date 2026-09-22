// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate session queries and RADIUS mutations by explicit permissions and expose one shared session stream.
// REASON      : Session consumers queried independently and mutation handlers remained callable without UI-level RBAC checks.
// RISK        : Session controls and query availability change for users without RADIUS permissions.
// MITIGATION  : Revert this file; session contract tests and backend permission checks remain the authoritative safety boundary.
// TESTING     : Focused frontend tests, type-check, lint, and authenticated E2E still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-RBAC-DATA-2026-09-19
// ============================================================

// [2026-05-10] Antigravity
// CHANGE  : Refactored useActiveSessions to use TanStack Query
// REASON  : Eliminate redundancy and implement NOC-grade data fetching patterns
// IMPACT  : SessionMonitor, UserExplorer, RadiusDashboard
// REF     : NOC-OPERATIONAL-REDESIGN

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
    getActiveSessions, 
    getSessionCounts, 
    disconnectSession, 
    changeBandwidth 
} from '@/services/radius-api';
import type { ActiveSession } from '@/services/radius-api';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { useAuth } from '@/context/AuthContext';

export interface UseActiveSessionsOptions {
    username?: string;
    nas_ip?: string;
    autoRefresh?: boolean;
    refreshInterval?: number;
}

export function useActiveSessions(options: UseActiveSessionsOptions = {}) {
    const { 
        username, 
        nas_ip, 
        autoRefresh = true, 
        refreshInterval = 15000 // NOC-standard 15s refresh
    } = options;

    const queryClient = useQueryClient();
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();
    const { hasPermission, loading: authLoading } = useAuth();
    const canRead = hasPermission('radius:read');
    const canWrite = hasPermission('radius:write');

    // Primary data query
    const { 
        data: sessions = [], 
        isLoading: sessionsLoading, 
        refetch: refreshSessions,
        error: sessionsError,
        dataUpdatedAt: sessionsUpdatedAt,
    } = useQuery({
        queryKey: ['radius', 'active-sessions', { username, nas_ip }],
        queryFn: () => getActiveSessions({ limit: 100, username, nas_ip }),
        refetchInterval: autoRefresh ? refreshInterval : false,
        staleTime: 5000,
        enabled: canRead && !authLoading,
    });

    // Counts query
    const { 
        data: counts = { active_sessions: 0, unique_users_today: 0 }, 
        isLoading: countsLoading,
        error: countsError,
        dataUpdatedAt: countsUpdatedAt,
    } = useQuery({
        queryKey: ['radius', 'session-counts'],
        queryFn: getSessionCounts,
        refetchInterval: autoRefresh ? refreshInterval : false,
        enabled: canRead && !authLoading,
    });

    const loading = sessionsLoading || countsLoading;

    const refresh = useCallback(async () => {
        if (!canRead) return;
        await Promise.all([
            refreshSessions(),
            queryClient.invalidateQueries({ queryKey: ['radius', 'session-counts'] })
        ]);
    }, [canRead, refreshSessions, queryClient]);

    const executeDisconnect = useCallback(async (session: ActiveSession): Promise<boolean> => {
        if (!canWrite) {
            showError("Permission denied", "RADIUS write permission is required to terminate a session.");
            return false;
        }

        try {
            await disconnectSession({
                nas_ip: session.nas_ip_address || '',
                username: session.username,
                session_id: session.acct_session_id || undefined
            });
            showSuccess("CoA request sent", `Disconnect request for ${session.username} acknowledged by engine.`);
            await queryClient.invalidateQueries({ queryKey: ['radius', 'active-sessions'] });
            return true;
        } catch (error) {
            showError("CoA request failed", error instanceof Error ? error.message : "The disconnect request failed.");
            return false;
        }
    }, [canWrite, queryClient, showError, showSuccess]);

    const handleDisconnect = useCallback((session: ActiveSession): Promise<boolean> => {
        return new Promise<boolean>((resolve) => {
            confirmAction({
                title: "Terminate session",
                message: `Are you sure you want to disconnect ${session.username}? This will send a PoD (packet of disconnect) to ${session.nas_ip_address}.`,
                type: 'danger',
                confirmLabel: 'Terminate',
                onConfirm: async () => resolve(await executeDisconnect(session)),
                onCancel: () => resolve(false),
            });
        });
    }, [confirmAction, executeDisconnect]);

    const handleDisconnectMany = useCallback(async (selectedSessions: ActiveSession[]): Promise<void> => {
        await Promise.all(selectedSessions.map(executeDisconnect));
    }, [executeDisconnect]);

    const handleBoost = useCallback(async (session: ActiveSession): Promise<void> => {
        if (!canWrite) {
            showError("Permission denied", "RADIUS write permission is required to change bandwidth.");
            return;
        }

        try {
            await changeBandwidth({
                username: session.username,
                nas_ip: session.nas_ip_address || '',
                max_down_kbps: 51200,
                max_up_kbps: 51200
            });
            showSuccess("CoA request sent", `Bandwidth boost applied to ${session.username}.`);
            await queryClient.invalidateQueries({ queryKey: ['radius', 'usage-trends'] });
            await refresh();
        } catch (error) {
            showError("CoA request failed", error instanceof Error ? error.message : "The bandwidth request failed.");
        }
    }, [canWrite, queryClient, refresh, showError, showSuccess]);

    const error = sessionsError ?? countsError;
    const lastUpdatedAt = Math.max(sessionsUpdatedAt, countsUpdatedAt) || undefined;

    return {
        sessions,
        counts,
        loading,
        canRead,
        canWrite,
        error,
        lastUpdatedAt,
        refresh,
        handleDisconnect,
        handleDisconnectMany,
        handleBoost
    };
}
