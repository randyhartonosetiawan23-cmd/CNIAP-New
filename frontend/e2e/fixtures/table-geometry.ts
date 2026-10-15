import type { Page } from '@playwright/test';
import { setupMainWorkspaces, mainNas, mainUser } from './main-workspaces';
import { policyRecord, profileRecord } from './profiles-policy';

/** Layout stress data mirrors the screenshot shapes, without live identities or writes. */
export async function setupTableGeometry(page: Page, theme = 'midnight') {
 const state = await setupMainWorkspaces(page, theme, ['radius:read', 'radius:write', 'radius:coa', 'policy:read', 'policy:write', 'monitoring:read', 'audit:read']);
 const users = [1, 2, 3].map(id => ({ ...mainUser, id, username: `staff_2026101100${id}`, full_name: `Campus operator ${id}, S.Pd., M.Pd.`, department: 'Programme of Road and Bridge Construction Engineering Technology', groups: ['Tendik'], active_sessions: 0, total_usage_30d: 0 }));
 const guests = [1, 2, 3].map(id => ({ ...mainUser, id: 10 + id, username: `guest_02ABCDEF000${id}`, full_name: null, department: null, groups: ['Guest'], active_sessions: 0, total_usage_30d: (id === 1 ? 213.6 : id === 2 ? 35.08 : 271.78) * 1024 * 1024, created_by: 'guest-auto-registration' }));
 const profiles = [
  { ...profileRecord, name: 'Students', description: null, simultaneous_use: 2, auto_disconnect_oldest: true, dynamic_bandwidth_split: true },
  { ...profileRecord, id: 2, name: 'Staff', description: null, simultaneous_use: 5, auto_disconnect_oldest: true, dynamic_bandwidth_split: false },
  { ...profileRecord, id: 3, name: 'Guest-VIP', description: null, simultaneous_use: 1000, auto_disconnect_oldest: false, dynamic_bandwidth_split: false },
 ].map(profile => ({ ...profile, mikrotik_group: null, mikrotik_address_list: null }));
 const policies = [
  { ...policyRecord, name: 'System: Dynamic Bandwidth Splitting', slug: 'system-dynamic-bandwidth-split', scope: 'accounting', hit_count: 1127275 },
  { ...policyRecord, id: 2, name: 'System: Auto-Disconnect Oldest Session', slug: 'system-auto-disconnect-oldest', scope: 'accounting', hit_count: 7302 },
 ];
 const nas = ['Campus engineering building', 'Campus computing building', 'Agricultural technology building', 'Integrated lecture building', 'Industrial engineering building'].map((shortname, index) => ({ ...mainNas, id: index + 1, shortname, nasname: `192.0.2.${index + 1}`, snmp_version: 'v3', uptime_seconds: 3 * 86400 + index * 3600, model: 'CCR2116-12G-4S+', mac_address: `02:10:20:30:40:0${index}`, extra_data: { capabilities: ['icmp', 'snmp', 'flow', 'dns', 'radius'], device_role: 'core_nas' } }));
 await page.route('**/api/**', route => {
  const url = new URL(route.request().url()), path = url.pathname.replace(/^\/cniap/, '').replace(/\/$/, '');
  if (path.endsWith('/radius/users')) {
   const q = url.searchParams.get('q');return route.fulfill({ json: [...users, ...guests].filter(user => !q || user.username.includes(q)) });
  }
  if (path.endsWith('/radius/nas/page')) return route.fulfill({ json: { items: nas, meta: { next_cursor: null, has_more: false, total: nas.length, page_size: 100, snapshot_at: new Date().toISOString() } } });
  if (path.endsWith('/radius/profiles')) return route.fulfill({ json: { status: 'success', data: profiles } });
  if (path.endsWith('/policy/rules')) return route.fulfill({ json: { status: 'success', data: policies } });
  return route.fallback();
 });
 return state;
}
