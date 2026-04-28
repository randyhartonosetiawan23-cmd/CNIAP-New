import { useState, useCallback, useEffect } from 'react';
import { 
    getActiveSessions, 
    getSessionCounts, 
    disconnectSession, 
    changeBandwidth 
} from '@/services/radiusApi';
import type { ActiveSession } from '@/services/radiusApi';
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
        refreshInterval = 30000 
    } = options;

    const [sessions, setSessions] = useState<ActiveSession[]>([]);
    const [counts, setCounts] = useState<{ active_sessions: number; unique_users_today?: number }>({ active_sessions: 0 });
    const [loading, setLoading] = useState(true);
    const { showSuccess, showError } = useToast();
    const { confirmAction } = useConfirmAction();

    const fetchSessions = useCallback(async () => {
        setLoading(true);
        try {
            const [sData, cData] = await Promise.all([
                getActiveSessions({ username, nas_ip }),
                getSessionCounts() as Promise<Record<string, number>>
            ]);
            setSessions(sData || []);
            setCounts({
                active_sessions: cData.active_sessions || 0,
                unique_users_today: cData.unique_users_today
            });
        } catch {
            showError("Session Fetch Error", "Could not retrieve active session list.");
        } finally {
            setLoading(false);
        }
    }, [username, nas_ip, showError]);

    useEffect(() => {
        const initFetch = async () => {
            await fetchSessions();
        };
        
        initFetch();

        if (autoRefresh) {
            const interval = setInterval(fetchSessions, refreshInterval);
            return () => clearInterval(interval);
        }
    }, [fetchSessions, autoRefresh, refreshInterval]);

    const handleDisconnect = async (session: ActiveSession) => {
        return new Promise<void>((resolve) => {
            confirmAction({
                title: "Terminate Session",
                message: `Are you sure you want to disconnect ${session.username}?`,
                type: 'danger',
                confirmLabel: 'Disconnect',
                onConfirm: async () => {
                    try {
                        await disconnectSession({
                            nas_ip: session.nas_ip_address || '',
                            username: session.username,
                            session_id: session.acct_session_id || undefined
                        });
                        showSuccess("CoA Sent", `Disconnect request for ${session.username} successful.`);
                        await fetchSessions();
                        resolve();
                    } catch (error) {
                        showError("CoA Failed", (error as Error).message);
                    }
                }
            });
        });
    };

    const handleBoost = async (session: ActiveSession) => {
        try {
            await changeBandwidth({
                username: session.username,
                nas_ip: session.nas_ip_address || '',
                max_down_kbps: 51200,
                max_up_kbps: 51200
            });
            showSuccess("CoA Sent", `Bandwidth boost applied to ${session.username}.`);
            await fetchSessions();
        } catch (error) {
            showError("CoA Failed", (error as Error).message);
        }
    };

    return {
        sessions,
        counts,
        loading,
        refresh: fetchSessions,
        handleDisconnect,
        handleBoost
    };
}
