import { apiFetch } from '@/lib/api-client';

export interface SnapshotResponse {
    id: string;
    device_id: number;
    device_name: string;
    config_type: string;
    created_at: string;
    triggered_by: string;
    size_bytes: number;
    config_content?: string;
}

export interface RollbackResponse {
    id: string;
    snapshot_id: string;
    device_name: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    started_at: string;
    finished_at?: string;
}

export const rollbackApi = {
    // List snapshots for a device
    listSnapshots: async (deviceId?: number) => {
        const query = deviceId ? `?device_id=${deviceId}` : '';
        return apiFetch<{ items: SnapshotResponse[] }>(`/automation/rollback/snapshots${query}`);
    },

    // Create a manual snapshot
    createSnapshot: async (deviceId: number, deviceName: string, configType: string = 'running') => {
        return apiFetch<SnapshotResponse>('/automation/rollback/snapshots', {
            method: 'POST',
            body: JSON.stringify({
                device_id: deviceId,
                device_name: deviceName,
                config_type: configType,
                triggered_by: 'manual'
            })
        });
    },

    // Trigger Rollback
    executeRollback: async (snapshotId: string, deviceName: string) => {
        return apiFetch<RollbackResponse>('/automation/rollback/execute', {
            method: 'POST',
            body: JSON.stringify({
                snapshot_id: snapshotId,
                device_name: deviceName
            })
        });
    },

    // History
    getHistory: async (deviceId?: number) => {
        const query = deviceId ? `?device_id=${deviceId}` : '';
        return apiFetch<{ items: RollbackResponse[] }>(`/automation/rollback/history${query}`);
    }
};
