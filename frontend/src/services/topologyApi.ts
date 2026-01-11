import { apiFetch } from '@/utils/api';

export interface TopologyNode {
    id: string;
    type: 'site' | 'room' | 'rack' | 'device' | 'endpoint';
    label: string;
    data: Record<string, unknown>;
    parent_id?: string;
}

export interface TopologyEdge {
    id: string;
    source: string;
    target: string;
    type: 'contains' | 'connected';
    label?: string;
}

export interface TopologyGraph {
    nodes: TopologyNode[];
    edges: TopologyEdge[];
}

export const topologyApi = {
    getGraph: async (): Promise<TopologyGraph> => {
        return apiFetch<TopologyGraph>('/topology/visual');
    },

    getEnhancedGraph: async (): Promise<TopologyGraph> => {
        return apiFetch<TopologyGraph>('/topology/visual/enhanced');
    }
};
