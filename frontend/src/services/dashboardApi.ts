import { apiFetch } from '@/utils/api';

export interface ExecutiveSummary {
    generated_at: string;
    health_score: number;
    health_grade: string;
    infrastructure: {
        total_hosts: number;
        online_hosts: number;
        offline_hosts: number;
        managed_sites: number;
        managed_devices: number;
    };
    security: {
        critical_alerts: number;
        compliance_score: number;
        active_threats: number;
    };
    traffic: {
        avg_throughput: string;
        peak_throughput: string;
        trend: 'up' | 'down' | 'stable';
    };
}

export const dashboardApi = {
    getExecutiveSummary: async (): Promise<ExecutiveSummary> => {
        // apiFetch automatically unwraps 'data' envelope
        return apiFetch<ExecutiveSummary>('/analytics/executive/summary');
    }
};
