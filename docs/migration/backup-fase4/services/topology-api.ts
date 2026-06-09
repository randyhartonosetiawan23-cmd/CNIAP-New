/**
 * Topology API Service
 *
 * Provides access to sites, rooms, devices, and network graph visualization.
 * [SECURE SDLC] standard: Typed responses, Error handling.
 *
 * Types aligned with backend: app/domains/topology/schemas/visual.py
 */

import { apiFetch } from "@/lib/api-client";

export interface Site {
    id: number;
    code: string;
    name: string;
    category: string;
    status: string;
    description?: string;
    contact_name?: string;
    contact_phone?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
    tags?: string[];
    comment?: string;
    extra_data?: Record<string, unknown>;
    created_at: string;
    updated_at?: string;
    created_by?: string;
    updated_by?: string;
}

/**
 * Node types from backend: site, room, rack, device, endpoint
 * Backend schema: app/domains/topology/schemas/visual.py → NodeType
 */
export type TopologyNodeType = 'site' | 'room' | 'rack' | 'device' | 'endpoint';

/**
 * Edge types from backend: contains (hierarchy), connected (link)
 * Backend schema: app/domains/topology/schemas/visual.py → EdgeType
 */
export type TopologyEdgeType = 'contains' | 'connected';

export interface TopologyNode {
    id: string;
    type: TopologyNodeType;
    label: string;
    data: Record<string, unknown>;
    parent_id?: string;
}

export interface TopologyEdge {
    id: string;
    source: string;
    target: string;
    type: TopologyEdgeType;
    label?: string;
}

export interface TopologyGraph {
    nodes: TopologyNode[];
    edges: TopologyEdge[];
    meta?: Record<string, unknown>;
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
