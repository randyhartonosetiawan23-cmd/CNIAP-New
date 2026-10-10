import type { PolicyRule, PolicyConditionGroup, PolicyAction, PolicyDeploymentResult } from '@/services/policy-api';

export const POLICY_LIST_LIMIT = 10000;
export const POLICY_SCOPES = ['authorization', 'post_auth', 'accounting', 'coa'];
export const POLICY_EFFECTS = ['permit', 'deny', 'drop'];
export const POLICY_OPERATORS = ['eq', 'neq', 'in', 'not_in', 'contains', 'regex', 'gt', 'lt', 'ip_subnet', 'geo_country', 'geo_asn', 'is_vpn', 'device_type', 'device_vendor'];
export const POLICY_ACTION_TYPES = ['radius_reply', 'radius_check', 'radius_coa', 'radius_coa_disconnect_oldest', 'log_audit', 'exec_webhook', 'bandwidth_limit', 'bandwidth_limit_dynamic', 'vlan_change', 'notify_admin'];
export interface PolicyFilters { scopes: string[]; effects: string[]; status: 'enabled' | 'disabled' | null }
export const EMPTY_POLICY_FILTERS: PolicyFilters = { scopes: [], effects: [], status: null };
export function filterPolicyRules(rules: PolicyRule[], query: string, filters: PolicyFilters): PolicyRule[] {
  const text = query.trim().toLowerCase();
  return rules.filter(rule => (!text || [rule.name, rule.slug, rule.description, ...(rule.tags ?? [])].some(value => value?.toLowerCase().includes(text))) &&
    (!filters.scopes.length || filters.scopes.includes(rule.scope)) && (!filters.effects.length || filters.effects.includes(rule.effect)) &&
    (!filters.status || rule.is_active === (filters.status === 'enabled')));
}
export function rulePayload(rule: Partial<PolicyRule>): Partial<PolicyRule> {
  return { name: rule.name?.trim() ?? '', slug: rule.slug?.trim() ?? '', description: rule.description ?? '', scope: rule.scope ?? 'authorization', effect: rule.effect ?? 'permit', priority: rule.priority ?? 50,
    is_active: rule.is_active ?? true, conditions: rule.conditions ?? { operator: 'AND', rules: [] }, actions: rule.actions ?? [], valid_from: rule.valid_from ?? null, valid_until: rule.valid_until ?? null, tags: rule.tags ?? [] };
}
export function validateRule(rule: Partial<PolicyRule>): string | null {
  if (!rule.name || rule.name.trim().length < 3 || rule.name.trim().length > 100) return 'Rule name must contain 3–100 characters.';
  if (!/^[a-z0-9_-]{3,100}$/.test(rule.slug ?? '')) return 'Slug must contain 3–100 lowercase letters, digits, hyphens, or underscores.';
  if (!POLICY_SCOPES.includes(rule.scope ?? '') || !POLICY_EFFECTS.includes(rule.effect ?? '')) return 'Select a supported execution scope and effect.';
  if (!Number.isInteger(rule.priority) || (rule.priority ?? 0) < 1 || (rule.priority ?? 0) > 999) return 'Priority must be a whole number from 1 to 999.';
  const groupValid = (group: PolicyConditionGroup): boolean => ['AND', 'OR'].includes(group.operator) && Array.isArray(group.rules) && group.rules.every(item => 'rules' in item ? groupValid(item) : /^[A-Za-z0-9_:.-]{2,64}$/.test(item.field) && POLICY_OPERATORS.includes(item.operator) && item.value !== undefined);
  if (!rule.conditions || !groupValid(rule.conditions)) return 'Conditions must contain valid groups, context fields, operators, and values.';
  for (const action of rule.actions ?? []) {
    if (!POLICY_ACTION_TYPES.includes(action.type)) return `Unsupported action type: ${action.type}`;
    if (['radius_reply', 'radius_check'].includes(action.type) && (!action.attr || !/^[A-Za-z0-9_.-]{1,64}$/.test(action.attr) || action.value == null)) return 'RADIUS reply/check actions require an attribute and value.';
    if (action.type === 'exec_webhook' && !action.params?.url) return 'Webhook actions require params.url.';
  }
  if ((rule.tags ?? []).some(tag => !/^[a-z0-9_-]+$/.test(tag))) return 'Tags use lowercase letters, digits, hyphens, and underscores.';
  if ([rule.valid_from, rule.valid_until].some(value => value && !Number.isFinite(new Date(value).getTime()))) return 'Validity dates must be valid ISO timestamps.';
  if (rule.valid_from && rule.valid_until && new Date(rule.valid_until) <= new Date(rule.valid_from)) return 'Valid-until must be after valid-from.';
  return null;
}
export function policySlug(name: string): string { return name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100); }
export const POLICY_TEMPLATES: { name: string; description: string; values: Partial<PolicyRule> }[] = [
  { name: 'Auto-disconnect oldest', description: 'Prepare an accounting rule using profile concurrency settings.', values: { name: 'Auto-disconnect oldest session', slug: 'auto-disconnect-oldest-session', description: 'Disconnect the oldest session when the profile device limit is exceeded.', scope: 'accounting', effect: 'permit', priority: 10, is_active: true,
    conditions: { operator: 'AND', rules: [{ field: 'Profile-Auto-Disconnect-Oldest', operator: 'eq', value: 'true' }, { field: 'Session-Count', operator: 'gt', value: '{{Profile-Simultaneous-Use}}' }] }, actions: [{ type: 'radius_coa_disconnect_oldest', limit: '{{Profile-Simultaneous-Use}}' }] } },
  { name: 'Dynamic bandwidth split', description: 'Prepare an accounting rule for a profile-linked bandwidth allocation.', values: { name: 'Dynamic bandwidth splitting', slug: 'dynamic-bandwidth-splitting', description: 'Split configured profile bandwidth among active sessions.', scope: 'accounting', effect: 'permit', priority: 20, is_active: true,
    conditions: { operator: 'AND', rules: [{ field: 'Profile-Dynamic-Bandwidth-Split', operator: 'eq', value: 'true' }, { field: 'Session-Count', operator: 'gt', value: '0' }] }, actions: [{ type: 'bandwidth_limit_dynamic', profile_id: '{{Profile-Bandwidth-ID}}' }] } },
];
export function parsePolicyActions(value: string): PolicyAction[] {
  const result: unknown = JSON.parse(value); if (!Array.isArray(result) || result.some(action => !action || typeof action !== 'object' || typeof action.type !== 'string')) throw new Error('Actions must be a JSON array of action objects.'); return result as PolicyAction[];
}

export function deploymentOutcome(result: PolicyDeploymentResult) {
  const targets = [['Rust', result.rust_engine?.message_id], ['Go', result.go_engine?.message_id]];
  const failures = targets.filter(([, id]) => !id || id.toLowerCase().startsWith('error:'));
  if (result.status !== 'success' || failures.length) return { success: false, message: `Synchronization was not confirmed for ${failures.map(([name]) => name).join(', ') || 'the requested targets'}. A successful target may already have received this request.` };
  return { success: true, message: `${result.deployed_count} eligible rules published to Rust and Go${result.policy_version == null ? '' : ` (version ${result.policy_version})`}. Engine application is not acknowledged by this endpoint.` };
}
