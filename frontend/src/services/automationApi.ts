/**
 * Automation API Service - CNIAP Enterprise Frontend
 * 
 * Connects to backend /api/v1/automation/* endpoints
 * for network device automation (backup, command, push)
 */

import { apiFetch } from "@/lib/api-client";

// ============================================================================
// Types matching backend models
// ============================================================================

export interface AutomationResponse {
    success: boolean;
    message: string | null;
    error: string | null;
    data: Record<string, unknown> | null;
}

export interface BackupResult {
    device: string;
    config_length: number;
    timestamp: string;
}

export interface CommandResult {
    device: string;
    output: string;
}

export interface PushResult {
    device: string;
    diff: string;
}

export interface BatchBackupResult {
    total: number;
    succeeded: number;
    failed: number;
}

export interface VendorInfo {
    vendor: string;
    napalm: string | null;
    netmiko: string | null;
    preferred: string;
}

export interface VendorsResponse {
    vendors: VendorInfo[];
    total: number;
}

// Job status for async operations
export interface AutomationJob {
    id: string;
    name: string;
    target_hosts: string[];
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
    status: 'pending' | 'running' | 'success' | 'failed' | 'timeout' | 'cancelled';
    created_at: string;
    started_at: string | null;
    completed_at: string | null;
    duration_seconds: number | null;
    error: string | null;
}

// --- Ansible Local ---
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

// --- AWX (Ansible Controller) ---
export interface AWXTemplate {
    id: number;
    name: string;
    description: string;
    playbook: string;
    ask_variables_on_launch: boolean;
    ask_limit_on_launch: boolean;
}

export interface AWXJobLaunch {
    job_id: number;
    status: string;
    message: string;
    url: string;
    created_at: string;
}

export interface AWXJobStatus {
    job_id: number;
    status: string;
    started: string | null;
    finished: string | null;
    elapsed: number;
    failed: boolean;
    can_view_stdout: boolean;
}

// ============================================================================
// API Service
// ============================================================================

export const automationService = {
    // === Device Backup ===

    /**
     * Backup config from a single device
     */
    backupDevice: async (deviceName: string): Promise<AutomationResponse> => {
        return apiFetch<AutomationResponse>('/automation/backup', {
            method: 'POST',
            body: JSON.stringify({ device_name: deviceName }),
        });
    },

    /**
     * Backup config from multiple devices in batch
     */
    backupBatch: async (params?: {
        group?: string;
        vendor?: string;
    }): Promise<AutomationResponse> => {
        return apiFetch<AutomationResponse>('/automation/backup/batch', {
            method: 'POST',
            body: JSON.stringify({
                group: params?.group ?? null,
                vendor: params?.vendor ?? null,
            }),
        });
    },

    // === Command Execution ===

    /**
     * Execute ad-hoc command on a device
     * Commands are validated against blocklist on backend
     */
    runCommand: async (deviceName: string, command: string): Promise<AutomationResponse> => {
        return apiFetch<AutomationResponse>('/automation/command', {
            method: 'POST',
            body: JSON.stringify({
                device_name: deviceName,
                command: command,
            }),
        });
    },

    // === Config Push ===

    /**
     * Push configuration to a device
     * @param dryRun - If true, only validate without applying
     */
    pushConfig: async (
        deviceName: string,
        config: string,
        dryRun: boolean = true
    ): Promise<AutomationResponse> => {
        return apiFetch<AutomationResponse>('/automation/push', {
            method: 'POST',
            body: JSON.stringify({
                device_name: deviceName,
                config: config,
                dry_run: dryRun,
            }),
        });
    },

    // === Vendor Information ===

    /**
     * Get list of supported vendors with driver info
     */
    listVendors: async (): Promise<VendorsResponse> => {
        return apiFetch<VendorsResponse>('/automation/vendors');
    },

    // === Ansible Local (Direct) ===

    getAnsibleStatus: async () => {
        return apiFetch<{ available: boolean; message: string }>('/automation/ansible-local/status');
    },

    runPlaybook: async (request: PlaybookRunRequest) => {
        return apiFetch<JobResponse>('/automation/ansible-local/run', {
            method: 'POST',
            body: JSON.stringify(request)
        });
    },

    upgradeFirmware: async (deviceName: string, version: string, preCheck: boolean = true) => {
        return apiFetch<JobResponse>('/automation/ansible-local/upgrade', {
            method: 'POST',
            body: JSON.stringify({
                device_name: deviceName,
                firmware_version: version,
                pre_check: preCheck,
                post_check: true
            })
        });
    },

    // === AWX (Ansible Controller) ===

    listAWXTemplates: async () => {
        return apiFetch<AWXTemplate[]>('/automation/awx/templates');
    },

    launchAWXJob: async (templateId: number, extraVars: Record<string, unknown> = {}, limit?: string) => {
        return apiFetch<AWXJobLaunch>('/automation/awx/jobs/trigger', {
            method: 'POST',
            body: JSON.stringify({
                template_id: templateId,
                extra_vars: extraVars,
                limit: limit
            })
        });
    },

    getAWXJobStatus: async (jobId: number) => {
        return apiFetch<AWXJobStatus>(`/automation/awx/jobs/${jobId}/status`);
    },

    getAWXJobStdout: async (jobId: number) => {
        return apiFetch<{ job_id: number; stdout: string }>(`/automation/awx/jobs/${jobId}/stdout`);
    },

    // === Helper Functions ===
    
    /**
     * Get user-friendly vendor display name
     */
    getVendorDisplayName: (vendor: string): string => {
        const vendorNames: Record<string, string> = {
            'mikrotik': 'MikroTik',
            'cisco_ios': 'Cisco IOS',
            'cisco_nxos': 'Cisco Nexus',
            'juniper': 'Juniper',
            'aruba': 'Aruba',
            'huawei': 'Huawei',
            'netgear': 'NETGEAR',
            'ruijie': 'Ruijie',
            'hp_procurve': 'HP ProCurve',
            'fortinet': 'Fortinet',
        };
        return vendorNames[vendor.toLowerCase()] || vendor.charAt(0).toUpperCase() + vendor.slice(1);
    },

    // === Config Templates ===

    /**
     * Get list of config templates
     */
    getTemplates: async (): Promise<ConfigTemplate[]> => {
        const response = await apiFetch<{ templates: ConfigTemplate[] }>('/automation/templates');
        return response.templates || [];
    },
};

// Config Template type for ZTP
export interface ConfigTemplate {
    id: string;
    name: string;
    vendor: string;
    content: string;
    description?: string;
    created_at: string;
    updated_at: string;
}

export default automationService;
