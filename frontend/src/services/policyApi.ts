import { apiFetch } from "@/utils/api";

export interface PolicyRule {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    scope: string;
    effect: string;
    priority: number;
    is_active: boolean;
    hit_count: number;
    last_hit_at: string | null;
    ab_test_enabled: boolean;
    ab_test_percentage: number;
    created_at: string;
    updated_at: string;
}

export interface PolicyStats {
    total_rules: number;
    active_rules: number;
    total_hits: number;
    ab_tests_running: number;
    scopes_distribution: Record<string, number>;
}

export const policyApi = {
    getRules: async (): Promise<PolicyRule[]> => {
        return apiFetch<PolicyRule[]>("/policy/rules");
    },

    getStats: async (): Promise<PolicyStats> => {
        return apiFetch<PolicyStats>("/policy/stats");
    },

    createRule: async (data: Partial<PolicyRule>): Promise<PolicyRule> => {
        return apiFetch<PolicyRule>("/policy/rules", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    updateRule: async (id: number, data: Partial<PolicyRule>): Promise<PolicyRule> => {
        return apiFetch<PolicyRule>(`/policy/rules/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },

    deleteRule: async (id: number): Promise<void> => {
        return apiFetch<void>(`/policy/rules/${id}`, {
            method: "DELETE",
        });
    },

    deployRules: async (): Promise<{ status: string; deployed_count: number }> => {
        return apiFetch<{ status: string; deployed_count: number }>("/policy/deploy", {
            method: "POST",
        });
    },

    // =========================================================================
    // History & Rollback
    // =========================================================================

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getHistory: async (limit = 10): Promise<{ count: number; deployments: Record<string, any>[] }> => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return apiFetch<{ count: number; deployments: Record<string, any>[] }>(`/policy/history?limit=${limit}`);
    },

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    previewDeployment: async (): Promise<any> => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return apiFetch<any>("/policy/deploy/preview", {
            method: "POST",
        });
    },

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    previewRollback: async (version: number): Promise<any> => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return apiFetch<any>(`/policy/rollback/preview?target_version=${version}`, {
            method: "POST",
        });
    },

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rollback: async (version: number): Promise<any> => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return apiFetch<any>("/policy/rollback/execute", {
            method: "POST",
            body: JSON.stringify({ target_version: version, confirm: true }),
        });
    },

    // =========================================================================
    // DLQ (Dead Letter Queue)
    // =========================================================================

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getDlqStats: async (): Promise<any> => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return apiFetch<any>("/policy/dlq/stats");
    },
};
