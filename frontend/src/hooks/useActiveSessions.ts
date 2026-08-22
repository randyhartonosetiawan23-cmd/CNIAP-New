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

    // Primary data query
    const { 
        data: sessions = [], 
        isLoading: sessionsLoading, 
        refetch: refreshSessions 
    } = useQuery({
        queryKey: ['radius', 'active-sessions', { username, nas_ip }],
        queryFn: () => getActiveSessions({ username, nas_ip }),
        refetchInterval: autoRefresh ? refreshInterval : false,
        staleTime: 5000,
    });

    // Counts query
    const { 
        data: counts = { active_sessions: 0, unique_users_today: 0 }, 
        isLoading: countsLoading 
    } = useQuery({
        queryKey: ['radius', 'session-counts'],
        queryFn: getSessionCounts,
        refetchInterval: autoRefresh ? refreshInterval : false,
    });

    const loading = sessionsLoading || countsLoading;

    const refresh = useCallback(async () => {
        await Promise.all([
            refreshSessions(),
            queryClient.invalidateQueries({ queryKey: ['radius', 'session-counts'] })
        ]);
    }, [refreshSessions, queryClient]);

    // // ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-22] [randyhartonosetiawan23@mhs.politala.ac.id]

    // CHANGE      : handleDisconnect now settles on cancel/error/success.
    // REASON      : The previous Promise only resolved inside onConfirm,
    //               leaving callers hanging forever when the user cancelled.
    //               Fixed setTimeout(1000) replaced with immediate TanStack
    //               invalidation for deterministic refetch.
    // RISK        : Low - behavioural fix; no API contract change.
    // MITIGATION  : Revert this file.
    // TESTING     : Manual E2E disconnect flow.
    // APPROVAL    : Randy Hartono Setiawan
    // REF         : docs/adr/0004-radius-session-identity-accounting-v2.md
    // ============================================================
    const handleDisconnect = async (session: ActiveSession): Promise<boolean> => {
        return new Promise<boolean>((resolve) => {
            confirmAction({
                title: "Terminate session",
                message: `Are you sure you want to disconnect ${session.username}? This will send a PoD (packet of disconnect) to ${session.nas_ip_address}.`,
                type: 'danger',
                confirmLabel: 'Terminate',
                onConfirm: async () => {
                    try {
                        await disconnectSession({
                            nas_ip: session.nas_ip_address || '',
                            username: session.username,
                            session_id: session.acct_session_id || undefined
                        });
                        showSuccess("CoA request sent", `Disconnect request for ${session.username} acknowledged by engine.`);
                        await queryClient.invalidateQueries({ queryKey: ['radius', 'active-sessions'] });
                        resolve(true);
                    } catch (error) {
                        showError("CoA request failed", (error as Error).message);
                        resolve(false);
                    }
                },
                onCancel: () => resolve(false),
            });
        });
    };

    const handleBoost = async (session: ActiveSession) => {
        try {
            await changeBandwidth({
                username: session.username,
                nas_ip: session.nas_ip_address || '',
                max_down_kbps: 51200, // 50Mbps Boost
                max_up_kbps: 51200
            });
            showSuccess("Coa request sent", `Bandwidth boost applied to ${session.username}.`);
            
            // Invalidate trends and usage as well
            queryClient.invalidateQueries({ queryKey: ['radius', 'usage-trends'] });
            await refresh();
        } catch (error) {
            showError("Coa request failed", (error as Error).message);
        }
    };

    return {
        sessions,
        counts,
        loading,
        refresh,
        handleDisconnect,
        handleBoost
    };
}

