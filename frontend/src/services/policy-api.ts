/**
 * Policy API Service - CNIAP v2
 *
 * Types aligned with backend: app/domains/policy/schemas/policy.py
 * Endpoints aligned with backend: app/domains/policy/router.py
 */

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align deployment-history records with the backend DeploymentSnapshot payload.
// REASON  : The frontend expected rules_count/details fields that the live endpoint never returns.
// IMPACT  : Read-only Policy history typing; request paths and mutation contracts are unchanged.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { apiFetch } from "@/lib/api-client";

// ─── Types (aligned with backend PolicyRulePublic) ───────────────────────────

export interface PolicyConditionRule {
    field: string;
    operator: string;
    value: unknown;
}

export interface PolicyConditionGroup {
    operator: "AND" | "OR";
    rules: (PolicyConditionRule | PolicyConditionGroup)[];
}

export interface PolicyAction {
    type: string;
    attr?: string;
    value?: unknown;
    params?: Record<string, unknown>;
    limit?: string | number;
    profile_id?: string | number;
    [key: string]: unknown;
}

export interface PolicyRule {
    id: number;
    name: string;
    slug: string;
    description: string | null;
    scope: string;
    effect: string;
    priority: number;
    is_active: boolean;
    version: number;
    conditions: PolicyConditionGroup;
    actions: PolicyAction[];
    valid_from: string | null;
    valid_until: string | null;
    tags: string[];
    hit_count: number;
    last_hit_at: string | null;
    ab_test_enabled: boolean;
    ab_test_percentage: number;
    created_at: string;
    updated_at: string | null;
    created_by: string | null;
    updated_by: string | null;
}

export interface PolicyStats {
    total_rules: number;
    active_rules: number;
    total_hits: number;
    ab_tests_running: number;
    scopes_distribution: Record<string, number>;
}

export interface DeploymentRecord {
    version: number;
    timestamp: string;
    deployed_by?: string;
    policies: Record<string, unknown>[];
    targets: string[];
    status: string;
    diff?: Record<string, unknown> | null;
    error_message?: string | null;
}

export interface PolicyDeploymentResult {
    status: string;
    policy_version?: number;
    deployed_count: number;
    targets?: string[];
    rust_engine?: { message_id?: string; rules?: Record<string, unknown>[] };
    go_engine?: { message_id?: string; policies_count?: number };
}

export interface DlqStats {
    total_messages: number;
    queues: Record<string, number>;
    oldest_message_at?: string;
}

export interface DlqMessage {
    id: string;
    queue: string;
    payload: Record<string, unknown>;
    error: string;
    created_at: string;
    retry_count: number;
}

// ─── API ─────────────────────────────────────────────────────────────────────

export const policyApi = {
    // ─── Rules CRUD ──────────────────────────────────────────────────────────
    getRules: async (skip = 0, limit = 100, signal?: AbortSignal): Promise<PolicyRule[]> => {
        return apiFetch<PolicyRule[]>(`/policy/rules?skip=${skip}&limit=${limit}`, { signal });
    },

    getRule: async (id: number): Promise<PolicyRule> => {
        return apiFetch<PolicyRule>(`/policy/rules/${id}`);
    },

    getStats: async (signal?: AbortSignal): Promise<PolicyStats> => {
        return apiFetch<PolicyStats>("/policy/stats", { signal });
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

    deleteRule: async (id: number): Promise<PolicyRule> => {
        return apiFetch<PolicyRule>(`/policy/rules/${id}`, {
            method: "DELETE",
        });
    },

    // ─── Deployment ──────────────────────────────────────────────────────────
    deployRules: async (): Promise<PolicyDeploymentResult> => {
        return apiFetch<PolicyDeploymentResult>("/policy/deploy", {
            method: "POST",
        });
    },

    // ─── History & Rollback ──────────────────────────────────────────────────
    getHistory: async (
        limit = 10,
        signal?: AbortSignal,
    ): Promise<{ count: number; deployments: DeploymentRecord[] }> => {
        return apiFetch<{ count: number; deployments: DeploymentRecord[] }>(
            `/policy/history?limit=${limit}`,
            { signal },
        );
    },

    /**
     * Preview rollback changes without applying
     * Backend: POST /policy/rollback/preview?target_version=N
     */
    previewRollback: async (
        version: number,
    ): Promise<Record<string, unknown>> => {
        return apiFetch<Record<string, unknown>>(
            `/policy/rollback/preview?target_version=${version}`,
            { method: "POST" },
        );
    },

    /**
     * Execute rollback to a previous version
     * Backend: POST /policy/rollback/execute with { target_version, confirm: true }
     */
    rollback: async (
        version: number,
    ): Promise<Record<string, unknown>> => {
        return apiFetch<Record<string, unknown>>("/policy/rollback/execute", {
            method: "POST",
            body: JSON.stringify({ target_version: version, confirm: true }),
        });
    },

    // ─── DLQ (Dead Letter Queue) ────────────────────────────────────────────
    getDlqStats: async (): Promise<DlqStats> => {
        return apiFetch<DlqStats>("/policy/dlq/stats");
    },

    getDlqMessages: async (
        queueFilter?: string,
        limit = 50,
    ): Promise<{ count: number; messages: DlqMessage[] }> => {
        const params = new URLSearchParams();
        if (queueFilter) params.set("queue_filter", queueFilter);
        params.set("limit", limit.toString());
        return apiFetch<{ count: number; messages: DlqMessage[] }>(
            `/policy/dlq/messages?${params}`,
        );
    },

    retryDlqMessage: async (messageId: string): Promise<Record<string, unknown>> => {
        return apiFetch<Record<string, unknown>>(`/policy/dlq/${messageId}/retry`, {
            method: "POST",
        });
    },

    acknowledgeDlqMessage: async (
        messageId: string,
    ): Promise<{ success: boolean; message: string }> => {
        return apiFetch<{ success: boolean; message: string }>(
            `/policy/dlq/${messageId}`,
            { method: "DELETE" },
        );
    },

    // ─── Supported Vendors ──────────────────────────────────────────────────
    getSupportedVendors: async (): Promise<{
        count: number;
        vendors: { id: string; name: string; features: string[] }[];
    }> => {
        return apiFetch("/policy/supported-vendors");
    },
};
