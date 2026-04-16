import { apiFetch } from '@/lib/api-client';

export interface XDPActionResponse {
    success: boolean;
    message: string;
    ip_address: string;
    action: string;
    timestamp: string;
}

export interface SpoofingAlert {
    mac_address: string;
    ip_address: string;
    nas_ip_address: string;
    username: string;
    session_id: string;
    event_time: string;
    spoof_type: 'user_hopping' | 'impossible_travel' | 'rapid_change';
    confidence_score: number;
    details: string;
}

export const securityApi = {
    // XDP / eBPF Operations
    blockIp: async (ip: string, reason: string, durationSeconds?: number) => {
        return apiFetch<XDPActionResponse>('/security/xdp/block', {
            method: 'POST',
            body: JSON.stringify({ ip_address: ip, reason, duration_seconds: durationSeconds })
        });
    },

    unblockIp: async (ip: string) => {
        return apiFetch<XDPActionResponse>('/security/xdp/unblock', {
            method: 'POST',
            body: JSON.stringify({ ip_address: ip })
        });
    },

    bulkBlock: async (ips: string[], reason: string) => {
        return apiFetch<XDPActionResponse[]>('/security/xdp/bulk-block', {
            method: 'POST',
            body: JSON.stringify({ ip_addresses: ips, reason })
        });
    },

    // Threat Detection
    checkSpoofing: async (lookbackMinutes: number = 60) => {
        return apiFetch<SpoofingAlert[]>('/security/spoofing/check', {
            method: 'POST',
            body: JSON.stringify({ lookback_minutes: lookbackMinutes })
        });
    }
};
