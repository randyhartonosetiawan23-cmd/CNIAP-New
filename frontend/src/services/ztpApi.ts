import { apiFetch } from "@/lib/api-client";

export interface ZtpProfile {
    id: string;
    name: string;
    mac_address: string;
    template_id: string;
    target_ip?: string;
    vendor: 'netgear' | 'mikrotik' | 'generic';
    description?: string;
    status: 'pending' | 'provisioning' | 'completed' | 'failed';
    last_seen?: string;
    provisioning_log?: string;
    created_at: string;
    updated_at: string;
}

export interface ZtpProfileCreate {
    name: string;
    mac_address: string;
    template_id: string;
    target_ip?: string;
    vendor: string;
    description?: string;
}

export const ztpApi = {
    getAll: async (): Promise<ZtpProfile[]> => {
        return apiFetch<ZtpProfile[]>('/automation/ztp/');
    },

    getById: async (id: string): Promise<ZtpProfile> => {
        return apiFetch<ZtpProfile>(`/automation/ztp/${id}`);
    },

    create: async (data: ZtpProfileCreate): Promise<ZtpProfile> => {
        return apiFetch<ZtpProfile>('/automation/ztp/', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    },

    update: async (id: string, data: Partial<ZtpProfileCreate>): Promise<ZtpProfile> => {
        return apiFetch<ZtpProfile>(`/automation/ztp/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        });
    },

    delete: async (id: string): Promise<void> => {
        return apiFetch<void>(`/automation/ztp/${id}`, {
            method: 'DELETE',
        });
    },
};
