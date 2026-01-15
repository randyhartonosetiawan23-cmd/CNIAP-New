/**
 * Topology API Service
 * 
 * Provides access to sites, rooms, devices, and network graph visualization.
 * [SECURE SDLC] standard: Typed responses, Error handling.
 */

import { apiFetch } from "@/utils/api";

export interface Site {
    id: number;
    code: string;
    name: string;
    category: string;
    status: string;
    description?: string;
    latitude?: number;
    longitude?: number;
    created_at: string;
}

export interface TopologyNode {
    id: string;
    label: string;
    type: 'router' | 'switch' | 'ap' | 'server' | 'firewall';
    status: 'online' | 'offline' | 'warning';
    ip?: string;
    site_id?: number;
}

export interface TopologyLink {
    source: string;
    target: string;
    type: 'fiber' | 'copper' | 'wireless';
    status: 'active' | 'down';
}

export interface TopologyGraph {
    nodes: TopologyNode[];
    links: TopologyLink[];
}

export const topologyService = {
    /**
     * Get all sites
     */
    getSites: async (): Promise<Site[]> => {
        return apiFetch<Site[]>("/topology/sites");
    },

    /**
     * Get specific site
     */
    getSite: async (id: number): Promise<Site> => {
        return apiFetch<Site>(`/topology/sites/${id}`);
    },

    /**
     * Get Dashboard Stats (Location based)
     */
    getLocationDashboard: async (): Promise<unknown> => {
        return apiFetch<unknown>("/topology/locations/dashboard");
    },

    /**
     * Get Visual Graph
     */
    getGraph: async (): Promise<TopologyGraph> => {
        return apiFetch<TopologyGraph>("/topology/visual");
    },

    /**
     * Get Enhanced Graph (with AI/Zabbix overlay)
     */
    getEnhancedGraph: async (): Promise<TopologyGraph> => {
        return apiFetch<TopologyGraph>("/topology/visual/enhanced");
    },
};

export default topologyService;
