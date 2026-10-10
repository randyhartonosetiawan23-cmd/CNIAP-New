import type { Page } from '@playwright/test';
import type { BandwidthProfile, RadiusProfile } from '../../src/types';
import type { PolicyRule } from '../../src/services/policy-api';

export const qosRecord: BandwidthProfile = { id: 7, name: 'Staff-Advanced', description: 'Independent directional bandwidth and burst windows', upload_limit: 3500000, download_limit: 12750000, upload_burst_limit: 6500000, download_burst_limit: 22000000, upload_burst_threshold: 2000000, download_burst_threshold: 8000000, upload_min_limit: 0, download_min_limit: 1500000, upload_burst_time: 7, download_burst_time: 19, max_data_mb: 4096, priority: 2, created_at: '2026-10-09T00:00:00Z', updated_at: null, created_by: 'fixture' };
export const profileRecord: RadiusProfile = { id: 1, name: 'Staff', description: 'Campus staff service profile with independent bandwidth limits', version: 3, tracking_mode: 'coarse', is_active: true, simultaneous_use: 2, session_timeout: 7200, auto_disconnect_oldest: true, dynamic_bandwidth_split: true, bandwidth_profile_id: 7, schedule_days: ['Mon', 'Wed', 'Fri'], schedule_start_time: '07:30', schedule_end_time: '17:45', mikrotik_group: 'campus-staff', mikrotik_address_list: 'trusted-staff', attributes: [{ kind: 'reply', attribute: 'Reply-Message', op: ':=', value: 'Campus staff' }, { kind: 'check', attribute: 'Cleartext-Password', op: ':=', value: 'fixture-private-value', is_sensitive: true }], created_at: '2026-10-09T00:00:00Z', updated_at: null, created_by: 'fixture' };
export const policyRecord: PolicyRule = { id: 1, name: 'Campus staff authorization', slug: 'campus-staff-authorization', description: 'Allow registered campus staff', scope: 'authorization', effect: 'permit', priority: 10, is_active: true, version: 3, hit_count: 42, last_hit_at: null, conditions: { operator: 'AND', rules: [{ field: 'User-Name', operator: 'eq', value: 'staff' }, { operator: 'OR', rules: [{ field: 'NAS-IP-Address', operator: 'ip_subnet', value: '192.0.2.0/24' }] }] }, actions: [{ type: 'radius_reply', attr: 'Reply-Message', value: 'Campus staff', params: {} }], tags: ['campus'], valid_from: null, valid_until: null, created_at: '2026-10-09T00:00:00Z', updated_at: null, created_by: 'fixture', updated_by: null, ab_test_enabled: false, ab_test_percentage: 0 };

export async function setupWorkspaces(page: Page, theme = 'midnight', permissions = ['radius:read', 'radius:write', 'policy:read', 'policy:write']) {
  const requests: { path: string; method: string; payload: Record<string, unknown> | null }[] = [];
  const profiles = [profileRecord, ...Array.from({ length: 25 }, (_, index) => ({ ...profileRecord, id: index + 2, name: `Profile-${String(index + 2).padStart(2, '0')}`, is_active: index % 2 === 0, bandwidth_profile_id: index % 2 ? null : 7, description: `Campus profile ${index + 2}`, attributes: [] }))];
  const bandwidth = [qosRecord, ...Array.from({ length: 25 }, (_, index) => ({ ...qosRecord, id: index + 8, name: `Template-${String(index + 8).padStart(2, '0')}`, priority: index % 8 + 1, download_burst_limit: null, upload_burst_limit: null, max_data_mb: null }))];
  const policies = [policyRecord, ...Array.from({ length: 25 }, (_, index) => ({ ...policyRecord, id: index + 2, name: `Rule-${String(index + 2).padStart(2, '0')}`, slug: `rule-${index + 2}`, scope: index % 2 ? 'accounting' : 'post_auth', effect: index % 2 ? 'deny' : 'permit', is_active: index % 2 === 0, hit_count: index + 3 }))];
  await page.addInitScript(({ theme, token }) => { localStorage.setItem('campus_nms_token', token); localStorage.setItem('campus-nms-theme', theme); }, { theme, token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ3b3Jrc3BhY2UtcmV2aWV3IiwiZXhwIjo0MTAyNDQ0ODAwfQ.fixture' });
  await page.route('**/api/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace(/^\/cniap/, '').replace(/\/$/, '');
    const method = request.method(), payload = request.postData() ? request.postDataJSON() as Record<string, unknown> : null;
    requests.push({ path, method, payload });
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { user: { id: 1, public_id: 'workspace-review', username: 'Workspace reviewer', role_slug: 'net_ops', permissions, is_superuser: false, require_password_change: false } } });
    if (path.endsWith('/policy/stats')) return route.fulfill({ json: { total_rules: policies.length, active_rules: policies.filter(rule => rule.is_active).length, total_hits: policies.reduce((total, rule) => total + rule.hit_count, 0), ab_tests_running: 0, scopes_distribution: { authorization: 1, accounting: 12, post_auth: 13 } } });
    if (path.endsWith('/policy/history')) return route.fulfill({ json: { count: 1, deployments: [{ version: 8, timestamp: '2026-10-09T00:00:00Z', deployed_by: 'fixture', policies: [{}], targets: ['rust_engine', 'go_engine'], status: 'success' }] } });
    if (path.endsWith('/policy/deploy')) return route.fulfill({ json: { status: 'success', policy_version: 9, deployed_count: 14, rust_engine: { message_id: 'fixture-rust' }, go_engine: { message_id: 'fixture-go' } } });
    for (const [endpoint, records] of [['/radius/profiles', profiles], ['/radius/bandwidth-profiles', bandwidth], ['/policy/rules', policies]] as const) {
      if (path.endsWith(endpoint) && method === 'GET') return route.fulfill({ json: { status: 'success', data: records } });
      if (path.endsWith(endpoint) && method === 'POST') return route.fulfill({ status: 201, json: { ...payload, id: 99 } });
      if (path.includes(endpoint + '/') && method === 'PATCH') return route.fulfill({ json: { ...payload, id: Number(path.split('/').pop()) } });
      if (path.includes(endpoint + '/') && method === 'DELETE') return route.fulfill({ json: { status: 'success' } });
    }
    if (path.endsWith('/radius/nas/page')) return route.fulfill({ json: { items: [{ id: 1, nasname: '192.0.2.1', shortname: 'Core-Router', type: 'mikrotik', vendor: 'MikroTik', is_enabled: true, is_monitored: true, is_online: true, is_snmp_active: true, snmp_port: 161, snmp_version: 'v2c', has_secret: true, ports: 0, latency_ms: 3, packet_loss: 0, active_sessions: 7, interface_info: {}, telemetry_channels: { icmp: { state: 'healthy' }, snmp: { state: 'healthy' } }, extra_data: { capabilities: ['icmp', 'snmp', 'radius'], device_role: 'core_nas' } }], meta: { next_cursor: null, has_more: false, total: 1, page_size: 100, snapshot_at: '2026-10-09T00:00:00Z' } } });
    if (path.endsWith('/terms')) return route.fulfill({ json: { data: { content: 'Isolated workspace review terms' } } });
    return route.fulfill({ json: [] });
  });
  return { requests, profiles, bandwidth, policies };
}
