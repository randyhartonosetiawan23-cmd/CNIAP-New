import { describe, expect, it } from 'vitest';
import type { PolicyRule } from '@/services/policy-api';
import { deploymentOutcome, EMPTY_POLICY_FILTERS, filterPolicyRules, parsePolicyActions, POLICY_TEMPLATES, rulePayload, validateRule } from './policy-workspace.utils';

describe('Policy contract regressions', () => {
  it('uses valid defaults and strips response-only projections on every create/update', () => {
    const payload = rulePayload({ name: 'New rule', slug: 'new-rule', id: 3, version: 9, hit_count: 99, ab_test_enabled: true });
    expect(payload).toMatchObject({ scope: 'authorization', effect: 'permit', priority: 50 });
    expect(validateRule(payload)).toBeNull();
    for (const key of ['id', 'version', 'hit_count', 'ab_test_enabled']) expect(payload).not.toHaveProperty(key);
    for (const template of POLICY_TEMPLATES) expect(validateRule(rulePayload(template.values))).toBeNull();
  });
  it('rejects missing slugs, unsupported effects/actions, invalid groups and invalid validity ranges', () => {
    const good = rulePayload({ name: 'New rule', slug: 'new-rule' });
    expect(validateRule({ ...good, slug: '' })).toMatch(/Slug/);
    expect(validateRule({ ...good, effect: 'accept' })).toMatch(/supported/);
    expect(validateRule({ ...good, actions: [{ type: 'radius_reply', attr: 'Reply-Message' }] })).toMatch(/attribute and value/);
    expect(validateRule({ ...good, conditions: { operator: 'AND', rules: [{ field: 'User-Name', operator: 'bogus', value: 'a' }] } })).toMatch(/Conditions/);
    expect(validateRule({ ...good, valid_from: 'not-a-date' })).toMatch(/timestamps/);
    expect(validateRule({ ...good, valid_from: '2026-10-10T00:00:00Z', valid_until: '2026-10-09T00:00:00Z' })).toMatch(/after/);
    expect(() => parsePolicyActions('{}')).toThrow(/JSON array/);
  });
  it('applies configured enabled/disabled filters and searches descriptions/tags', () => {
    const rules = [{ name: 'First', slug: 'first', description: 'Campus account', tags: ['campus'], scope: 'authorization', effect: 'permit', is_active: true }, { name: 'Second', slug: 'second', tags: [], scope: 'accounting', effect: 'deny', is_active: false }] as PolicyRule[];
    expect(filterPolicyRules(rules, '', { ...EMPTY_POLICY_FILTERS, status: 'disabled' })).toEqual([rules[1]]);
    expect(filterPolicyRules(rules, 'campus', EMPTY_POLICY_FILTERS)).toEqual([rules[0]]);
  });
  it('does not equate a success envelope or publish ID with acknowledged engine application', () => {
    expect(deploymentOutcome({ status: 'success', deployed_count: 2, rust_engine: { message_id: 'rust-id' }, go_engine: { message_id: 'error: broker unavailable' } })).toMatchObject({ success: false });
    expect(deploymentOutcome({ status: 'success', deployed_count: 2 })).toMatchObject({ success: false });
    const accepted = deploymentOutcome({ status: 'success', policy_version: 8, deployed_count: 2, rust_engine: { message_id: 'rust-id' }, go_engine: { message_id: 'go-id' } });
    expect(accepted.success).toBe(true); expect(accepted.message).toContain('not acknowledged');
  });
});
