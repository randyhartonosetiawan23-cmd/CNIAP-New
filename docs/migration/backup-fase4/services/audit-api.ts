/**
 * Audit API Service - CNIAP Frontend
 * Provides audit logs, IP access control, and rate limit checking
 */

import { apiFetch } from '@/lib/api-client';

// =============================================================================
// TYPES
// =============================================================================

export interface AuditLog {
    id: number;
    user_id?: number;
    username?: string;
    action: string;
    resource_type?: string;
    resource_id?: string;
    details?: string;
    ip_address?: string;
    user_agent?: string;
    severity: 'debug' | 'info' | 'warning' | 'error' | 'critical';
    success: boolean;
    request_id?: string;
    timestamp: string;
}

export interface IpAccessRule {
    id: number;
    ip_address: string;
    rule_type: 'whitelist' | 'blacklist';
    description?: string;
    applies_to_role?: string;
    is_active: boolean;
    created_by?: string;
    created_at: string;
}

export interface AuditLogFilters {
    limit?: number;
    offset?: number;
    user_id?: number;
    action?: string;
    entity_type?: string;
    severity?: string;
    start_date?: string;
    end_date?: string;
}

// =============================================================================
// API FUNCTIONS
// =============================================================================

/**
 * Get audit logs with optional filtering
 */
export async function getAuditLogs(filters: AuditLogFilters = {}): Promise<{ data: AuditLog[]; total: number }> {
    const params = new URLSearchParams();
    if (filters.limit) params.set('limit', filters.limit.toString());
    if (filters.offset) params.set('offset', filters.offset.toString());
    if (filters.user_id) params.set('user_id', filters.user_id.toString());
    if (filters.action) params.set('action', filters.action);
    if (filters.entity_type) params.set('entity_type', filters.entity_type);
    if (filters.severity) params.set('severity', filters.severity);
    if (filters.start_date) params.set('start_date', filters.start_date);
    if (filters.end_date) params.set('end_date', filters.end_date);

    const query = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ data: AuditLog[]; total: number }>(`/audit/logs${query}`, {
        skipUnwrap: true
    });
}

/**
 * Get audit logs count
 */
export async function getAuditLogsCount(filters?: { start_date?: string; end_date?: string }): Promise<number> {
    const params = new URLSearchParams();
    if (filters?.start_date) params.set('start_date', filters.start_date);
    if (filters?.end_date) params.set('end_date', filters.end_date);

    const query = params.toString() ? `?${params.toString()}` : '';
    const response = await apiFetch<{ count: number }>(`/audit/logs/count${query}`);
    return response.count;
}

/**
 * Get IP access control rules
 */
export async function getIpRules(filters?: { rule_type?: string; is_active?: boolean }): Promise<IpAccessRule[]> {
    const params = new URLSearchParams();
    if (filters?.rule_type) params.set('rule_type', filters.rule_type);
    if (filters?.is_active !== undefined) params.set('is_active', filters.is_active.toString());

    const query = params.toString() ? `?${params.toString()}` : '';
    const response = await apiFetch<{ data: IpAccessRule[] }>(`/audit/ip-rules${query}`);
    return response.data;
}

/**
 * Create IP access control rule
 */
export async function createIpRule(data: {
    ip_address: string;
    rule_type: 'whitelist' | 'blacklist';
    description?: string;
    applies_to_role?: string;
}): Promise<IpAccessRule> {
    const params = new URLSearchParams();
    params.set('ip_address', data.ip_address);
    params.set('rule_type', data.rule_type);
    if (data.description) params.set('description', data.description);
    if (data.applies_to_role) params.set('applies_to_role', data.applies_to_role);

    const response = await apiFetch<{ data: IpAccessRule }>(`/audit/ip-rules?${params.toString()}`, {
        method: 'POST',
    });
    return response.data;
}

/**
 * Delete IP access control rule
 */
export async function deleteIpRule(ruleId: number): Promise<void> {
    await apiFetch(`/audit/ip-rules/${ruleId}`, { method: 'DELETE' });
}

/**
 * Check if user or IP is rate limited
 */
export async function checkRateLimit(params: { username?: string; ip_address?: string }): Promise<{
    is_rate_limited: boolean;
    reason?: string;
}> {
    const searchParams = new URLSearchParams();
    if (params.username) searchParams.set('username', params.username);
    if (params.ip_address) searchParams.set('ip_address', params.ip_address);

    const response = await apiFetch<{ is_rate_limited: boolean; reason?: string }>(
        `/audit/rate-limit/check?${searchParams.toString()}`
    );
    return response;
}

export const auditService = {
    getAuditLogs,
    getAuditLogsCount,
    getIpRules,
    createIpRule,
    deleteIpRule,
    checkRateLimit,
};

export default auditService;
