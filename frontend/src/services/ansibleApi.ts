import { apiFetch } from '@/utils/api';

// API prefix sesuai backend router: /automation/ansible-local
const ANSIBLE_PREFIX = '/automation/ansible-local';

export interface PlaybookRunRequest {
    playbook: string;
    extra_vars?: Record<string, unknown>;
    limit?: string;
    tags?: string[];
    check_mode?: boolean;
}

export interface JobResponse {
    job_id: string;
    status: string;
    message: string;
    data?: unknown;
}

export const ansibleApi = {
    getStatus: async () => {
        return apiFetch<{ available: boolean; message: string }>(`${ANSIBLE_PREFIX}/status`);
    },

    runPlaybook: async (request: PlaybookRunRequest) => {
        return apiFetch<JobResponse>(`${ANSIBLE_PREFIX}/run`, {
            method: 'POST',
            body: JSON.stringify(request)
        });
    },

    upgradeFirmware: async (deviceName: string, version: string, preCheck: boolean = true) => {
        return apiFetch<JobResponse>(`${ANSIBLE_PREFIX}/upgrade`, {
            method: 'POST',
            body: JSON.stringify({
                device_name: deviceName,
                firmware_version: version,
                pre_check: preCheck,
                post_check: true
            })
        });
    },

    // For listing available playbooks (mocked or if endpoint existed) - we'll just allow typing for now
    // or we could add a list endpoint if the backend supports it. Currently backend doesn't explicitly list files.
};
