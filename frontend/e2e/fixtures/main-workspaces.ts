import type { Page } from '@playwright/test';
import { setupWorkspaces, profileRecord } from './profiles-policy';

export const mainUser = { id: 1, username: 'campus.operator', full_name: 'Campus network operations account', department: 'ICT and infrastructure', comment: 'Operational account', is_active: true, groups: ['Staff'], custom_attributes: [], created_at: '2026-10-01T00:00:00Z', created_by: 'fixture', active_sessions: 2, total_usage_30d: 104857600, bandwidth_limit_kbps: 10000, upload_limit_kbps: 3500, data_quota_mb: 1024, time_quota_hours: 24 };
export const mainNas = { id: 1, nasname: '192.0.2.1', shortname: 'Core-Router', type: 'mikrotik', vendor: 'MikroTik', is_enabled: true, is_monitored: true, is_online: true, is_snmp_active: true, snmp_port: 161, snmp_version: 'v2c', has_secret: true, ports: 0, latency_ms: 3, packet_loss: 0, active_sessions: 7, interface_info: {}, telemetry_channels: { icmp: { state: 'healthy', last_seen: new Date().toISOString() }, snmp: { state: 'healthy' } }, extra_data: { capabilities: ['icmp', 'snmp', 'radius', 'flow', 'dns'], device_role: 'core_nas' } };
export const mainSessions = [1, 2].map(id => ({ id, username: mainUser.username, acct_session_id: `campus-session-${id}`, nas_ip_address: '192.0.2.1', framed_ip_address: `192.0.2.${id + 10}`, mac_address: '02:10:20:30:40:50', acct_start_time: new Date(Date.now() - id * 3600000).toISOString(), session_duration_seconds: id * 3600, hostname: 'Campus laptop', vendor: 'Fixture vendor', bytes_in: 1048576, bytes_out: 2097152 }));

export async function setupMainWorkspaces(page: Page, theme = 'midnight', permissions = ['radius:read','radius:write','policy:read','policy:write','monitoring:read','audit:read']) {
  const original = await setupWorkspaces(page, theme, permissions);
  const requests: { path: string; method: string }[] = [];
  await page.route('**/api/**', route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.replace(/^\/cniap/, '').replace(/\/$/, '');
    requests.push({ path, method: request.method() });
    const json = (value: unknown) => route.fulfill({ json: value });
    if (path.endsWith('/radius/users')) return json([mainUser, { ...mainUser, id: 2, username: 'guest_fixture', full_name: 'Guest account', department: 'Guest network', groups: ['Guest'] }].filter(user => !url.searchParams.get('q') || user.username.includes(url.searchParams.get('q')!)));
    if (path.endsWith('/radius/users/campus.operator')) return json(mainUser);
    if (path.endsWith('/radius/sessions/active')) return json(mainSessions);
    if (path.endsWith('/radius/users/campus.operator/usage')) return json({ username: mainUser.username, total_bytes_in: 10485760, total_bytes_out: 94371840, total_sessions: 12, total_duration_seconds: 28800 });
    if (path.endsWith('/radius/quotas/campus.operator')) return json({ daily_time_seconds: 3600, monthly_time_seconds: 10800, daily_data_bytes: 1048576, monthly_data_bytes: 52428800 });
    if (path.endsWith('/radius/diagnostic/devices/campus.operator')) return json([{ mac: '02:10:20:30:40:50', vendor: 'Fixture vendor', hostname: 'Campus laptop', os: { family: 'Linux', flavor: null }, device_type: 'laptop', last_seen: new Date().toISOString(), session_count: 12 }]);
    if (path.endsWith('/radius/diagnostic/domains/campus.operator')) return json([{ domain: 'campus.example', hits: 12 }]);
    if (path.endsWith('/radius/profiles/Staff/analytics')) return json({ profile_name: profileRecord.name, active_users: 3, total_sessions: 24, total_bytes: 104857600 });
    if (path.endsWith('/radius/stats')) return json({ total_users: 26, active_sessions: 7, today_bandwidth_bytes: 104857600, today_bandwidth_mib: 100 });
    if (path.endsWith('/radius/nas/health')) return json({ total: 2, online: 1, offline: 1, unknown: 0, checked_at: new Date().toISOString(), results: [{ nas_id: 1, nasname: '192.0.2.1', shortname: 'Core-Router', status: 'online', latency_ms: 3, packet_loss: 0, availability_pct: 99.994, last_check: new Date().toISOString(), error: null }, { nas_id: 2, nasname: '192.0.2.2', shortname: 'Access-Router', status: 'offline', latency_ms: null, packet_loss: 100, availability_pct: 98.5, last_check: new Date().toISOString(), error: null }] });
    if (path.endsWith('/radius/nas/outages/summary')) return json({ total_nas: 2, monitored_nas: 2, within_sla_24h: 1, within_sla_7d: 1, within_sla_30d: 1, breached_24h: 1, breached_7d: 1, breached_30d: 1, overall_uptime_24h: 99.994, overall_uptime_7d: 99.95, overall_uptime_30d: 99.91, sla_target_pct: 99.9 });
    if (path.endsWith('/radius/nas/1')) return json(mainNas);
    if (path.endsWith('/radius/nas/1/analytics')) return json({ nas_id:1,nasname:'192.0.2.1',unique_users:3,total_sessions:24,total_bytes:104857600,health:{} });
    if (path.endsWith('/radius/nas/1/flow-summary')) return json({ nas_id:1,nasname:'192.0.2.1',exporter:'192.0.2.1',window_hours:24,state:'inactive',latest_seen:null,bytes:0,packets:0,flows:0,top_sources:[],top_destinations:[],reason:'no_sample' });
    if (path.endsWith('/radius/nas/192.0.2.1/dns-forensics')) return json({ top_domains:[],recent_logs:[] });
    if (path.endsWith('/radius/nas/1/outages/current')) return json({ has_open_outage: false, outage: null });
    if (path.endsWith('/radius/nas/1/outages')) return json({ items: [], pagination: { total: 0, page: 1, page_size: 20, total_pages: 1 } });
    if (path.endsWith('/radius/nas/1/sla')) return json({ nas_id: 1, sla_target_pct: 99.9, periods: [] });
    if (path.endsWith('/radius/nas/sla/bulk')) return json([]);
    if (path.endsWith('/radius/nas/1/service-impact')) return json([]);
    if (path.endsWith('/radius/nas/1/ports/stats')) return json({ nas_id: 1, ports: [] });
    if (path.endsWith('/radius/sessions/coa-metrics')) return permissions.includes('audit:read') ? json({ total: 3, success_rate: 66.7, avg_latency_ms: 8, failure_count: 1, period_hours: 24 }) : route.fulfill({status:403,json:{detail:'Access denied. Required permission: audit:read'}});
    if (path.endsWith('/radius/sessions/coa-logs')) return permissions.includes('audit:read') ? json([]) : route.fulfill({status:403,json:{detail:'Access denied. Required permission: audit:read'}});
    if (path.endsWith('/radius/stats/failed-logins')) return json([{ username: 'guest_fixture', date: new Date().toISOString(), reason: 'Access-Reject - Invalid password' }]);
    if (path.endsWith('/radius/users/stats/distribution')) return json([{ name: 'Staff', users: 12 }, { name: 'Guest', users: 14 }]);
    if (path.endsWith('/radius/stats/top-consumers')) return json([{ username: mainUser.username, full_name: mainUser.full_name, total_bytes: 104857600, total_sessions: 12 }]);
    if (path.endsWith('/radius/stats/network/trends')) return json([{ time: new Date().toISOString(), download: 2097152, upload: 1048576, total: 3145728, sessions: 2 }]);
    if (path.endsWith('/radius/accounting')) return json({ items: [{ radacctid: 1, username: mainUser.username, nasipaddress: '192.0.2.1', framedipaddress: '192.0.2.11', acctsessionid: 'old-session', acctstarttime: new Date(Date.now() - 90 * 86400000).toISOString(), acctstoptime: new Date().toISOString(), acctsessiontime: 3600, acctinputoctets: 1048576, acctoutputoctets: 2097152, acctterminatecause: 'User-Request', callingstationid: '02:10:20:30:40:50' }], meta: { total:1,limit:200,offset:0,has_next:false,has_prev:false } });
    if (path.endsWith('/zabbix/hosts')) return json([{ hostid: '1001', host: 'mikrotik-core', name: 'Core router', status: '0', available: '1', groups: [] }, { hostid: '1002', host: 'access-router', name: 'Access router', status: '0', available: '1', groups: [] }]);
    if (path.endsWith('/advanced-bandwidth-analytics')) return json({ period: url.searchParams.get('period'), host_id: path.split('/').at(-2), physical: [{ name: 'ether1', in: [{ timestamp: Date.now() - 60000, value: 1000000 }, { timestamp: Date.now(), value: 2000000 }], out: [{ timestamp: Date.now() - 60000, value: 500000 }, { timestamp: Date.now(), value: 750000 }] }], vlan: [{ name: 'vlan-campus', in: [], out: [] }] });
    if (path.endsWith('/items')) return json([{ name: 'Interface ether1: Bits received', key_: 'net.if.in[ether1]', units: 'bps' }, { name: 'Interface ether1: Bits sent', key_: 'net.if.out[ether1]', units: 'bps' }]);
    if (path.endsWith('/portal/config')) return json({ enable_guest_access: true, guest_policy_mode: 'global', guest_radius_profile_id: 1, guest_password: 'fixture-password', enable_guest_cleanup: true, guest_retention_days: 7 });
    if (path.endsWith('/guest-profiles')) return json([{ id: 1, name: 'Guest' }]);
    return route.fallback();
  });
  return { ...original, requests };
}
