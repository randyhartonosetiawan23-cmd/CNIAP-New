/**
 * Discovery API Service - Campus NMS Frontend
 * 
 * Connects to:
 * - Backend /api/v1/topology/* endpoints (device discovery)
 * - Go Engine for SNMP operations (via RabbitMQ/backend proxy)
 */

import { apiFetch } from "@/utils/api";

// ============================================================================
// Types
// ============================================================================

export interface DiscoveredDevice {
    id: number;
    ip_address: string;
    mac_address: string | null;
    hostname: string | null;
    vendor: string | null;
    model: string | null;
    device_type: 'switch' | 'router' | 'ap' | 'server' | 'unknown';
    snmp_reachable: boolean;
    ssh_reachable: boolean;
    discovered_at: string;
    last_seen: string;
    interfaces: number;
    status: 'online' | 'offline' | 'unknown';
}

export interface DiscoveryScan {
    id: string;
    network: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    devices_found: number;
    started_at: string;
    completed_at: string | null;
    duration_seconds: number | null;
    error: string | null;
}

export interface NetworkSubnet {
    cidr: string;
    name: string;
    vlan_id: number | null;
    devices_count: number;
    last_scan: string | null;
}

export interface SNMPInfo {
    sys_name: string;
    sys_descr: string;
    sys_contact: string;
    sys_location: string;
    uptime_seconds: number;
    interfaces: SNMPInterface[];
}

export interface SNMPInterface {
    index: number;
    name: string;
    type: string;
    status: 'up' | 'down' | 'testing';
    speed_mbps: number;
    mac_address: string | null;
}

export interface DiscoveryStats {
    total_devices: number;
    online_devices: number;
    switches: number;
    routers: number;
    access_points: number;
    last_scan: string | null;
    scans_today: number;
}

// ============================================================================
// API Service
// ============================================================================

export const discoveryService = {
    // === Discovery Operations ===

    /**
     * Start a network discovery scan
     */
    startScan: async (params: {
        network: string;  // CIDR notation, e.g. "192.168.1.0/24"
        snmp_community?: string;
    }): Promise<DiscoveryScan> => {
        return apiFetch<DiscoveryScan>('/topology/discovery/scan', {
            method: 'POST',
            body: JSON.stringify(params),
        });
    },

    /**
     * Get scan status/history
     */
    getScans: async (params?: {
        status?: string;
        limit?: number;
    }): Promise<DiscoveryScan[]> => {
        const queryParams = new URLSearchParams();
        if (params?.status) queryParams.set('status', params.status);
        if (params?.limit) queryParams.set('limit', String(params.limit));
        const query = queryParams.toString();
        return apiFetch<DiscoveryScan[]>(`/topology/discovery/scans${query ? `?${query}` : ''}`);
    },

    // === Discovered Devices ===

    /**
     * Get all discovered devices
     */
    getDevices: async (params?: {
        device_type?: string;
        status?: string;
        search?: string;
    }): Promise<DiscoveredDevice[]> => {
        const queryParams = new URLSearchParams();
        if (params?.device_type) queryParams.set('device_type', params.device_type);
        if (params?.status) queryParams.set('status', params.status);
        if (params?.search) queryParams.set('search', params.search);
        const query = queryParams.toString();
        return apiFetch<DiscoveredDevice[]>(`/topology/devices${query ? `?${query}` : ''}`);
    },

    /**
     * Get device details with SNMP info
     */
    getDeviceDetails: async (id: number): Promise<DiscoveredDevice & { snmp_info?: SNMPInfo }> => {
        return apiFetch<DiscoveredDevice & { snmp_info?: SNMPInfo }>(`/topology/devices/${id}`);
    },

    /**
     * Delete a discovered device
     */
    deleteDevice: async (id: number): Promise<void> => {
        await apiFetch(`/topology/devices/${id}`, { method: 'DELETE' });
    },

    /**
     * Add device to NAS table (promote to managed device)
     */
    promoteToNas: async (id: number): Promise<{ success: boolean; nas_id: number }> => {
        return apiFetch(`/topology/devices/${id}/promote`, { method: 'POST' });
    },

    // === Network Subnets ===

    /**
     * Get configured network subnets
     */
    getSubnets: async (): Promise<NetworkSubnet[]> => {
        return apiFetch<NetworkSubnet[]>('/topology/subnets');
    },

    // === Statistics ===

    /**
     * Get discovery statistics
     */
    getStats: async (): Promise<DiscoveryStats> => {
        return apiFetch<DiscoveryStats>('/topology/discovery/stats');
    },

    // === Helpers ===

    /**
     * Get device type icon name
     */
    getDeviceIcon: (type: string): string => {
        const icons: Record<string, string> = {
            'switch': 'server',
            'router': 'router',
            'ap': 'wifi',
            'server': 'database',
            'unknown': 'help-circle',
        };
        return icons[type] || 'help-circle';
    },

    /**
     * Format uptime
     */
    formatUptime: (seconds: number): string => {
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        if (days > 0) return `${days}d ${hours}h`;
        if (hours > 0) return `${hours}h ${mins}m`;
        return `${mins}m`;
    },
};

export default discoveryService;
