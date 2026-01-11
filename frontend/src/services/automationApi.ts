/**
 * Automation API Service - Campus NMS Frontend
 * 
 * Connects to backend /api/v1/automation/* endpoints
 * for network device automation (backup, command, push)
 */

import { apiFetch } from "@/utils/api";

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

// Config Template for ZTP
export interface ConfigTemplate {
    id: string;
    name: string;
    vendor: string;
    content: string;
    description?: string;
    created_at: string;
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

    // === Config Templates ===

    /**
     * Get list of config templates for ZTP
     */
    getTemplates: async (): Promise<ConfigTemplate[]> => {
        const res = await apiFetch<{ items: ConfigTemplate[] }>('/automation/templates');
        return res.items || [];
    },

    // === Helper Methods ===

    /**
     * Check if a vendor uses NAPALM (structured data)
     */
    isNapalmVendor: (vendor: VendorInfo): boolean => {
        return vendor.preferred === 'napalm';
    },

    /**
     * Get vendor display name (formatted)
     */
    getVendorDisplayName: (vendor: string): string => {
        const names: Record<string, string> = {
            'cisco_ios': 'Cisco IOS',
            'cisco_xe': 'Cisco IOS-XE',
            'cisco_nxos': 'Cisco NX-OS',
            'mikrotik': 'MikroTik RouterOS',
            'ruijie': 'Ruijie RGOS',
            'ubiquiti': 'UniFi Switch',
            'ubiquiti_udm': 'UniFi Dream Machine',
            'netgear': 'Netgear ProSafe',
            'juniper': 'Juniper Junos',
            'aruba': 'Aruba AOS-CX',
            'huawei': 'Huawei',
            'generic': 'Generic (Linux)',
        };
        return names[vendor] || vendor;
    },
};

export default automationService;
