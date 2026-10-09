import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { RadiusUser } from '../../src/services/radius-api';

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlMmUiLCJleHAiOjQxMDI0NDQ4MDB9.fixture';
const account = (username: string, id: number, enabled = true): RadiusUser => ({ id, username, is_active: enabled,
  full_name: 'Campus operator', department: 'ICT', comment: 'Approved, "campus"', groups: ['campus'],
  custom_attributes: [], created_at: '2026-10-08T00:00:00Z', created_by: 'admin', active_sessions: 700, total_usage_30d: 0 });
const sample = [account('operator01', 1), account('guest_aabb', 2), account('guest_ccdd', 3, false)];

async function setup(page: Page, options: { users?: RadiusUser[]; readOnly?: boolean; failCreate?: boolean } = {}) {
  const writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
  let failRegistry = false;
  await page.addInitScript(token => { localStorage.setItem('campus_nms_token', token); localStorage.setItem('campus-nms-theme', 'midnight'); }, token);
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, '');
    const method = route.request().method();
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { user: { id: 1, username: 'Test operator', is_superuser: false, role_slug: options.readOnly ? 'viewer' : 'net_ops', permissions: options.readOnly ? ['radius:read'] : ['radius:read', 'radius:write', 'device:read', 'audit:read'], require_password_change: false } } });
    if (method !== 'GET' && /\/radius\/users(?:\/|$)/.test(path)) {
      writes.push({ method, path, body: route.request().postDataJSON() ?? {} });
      if (options.failCreate && method === 'POST') return route.fulfill({ status: 422, json: { detail: 'Fixture rejected account' } });
      if (path.endsWith('/guest_ccdd') && method === 'PATCH') return route.fulfill({ status: 500, json: { detail: 'Fixture batch failure' } });
      return route.fulfill({ json: { data: { status: 'success' } } });
    }
    if (path.endsWith('/radius/users')) {
      const params = new URL(route.request().url()).searchParams;
      const all = (options.users ?? sample).filter(user => !params.get('q') || user.username.includes(params.get('q')!));
      return route.fulfill(failRegistry ? { status: 503, json: { detail: 'Unavailable' } } : { json: all.slice(0, Number(params.get('limit') ?? 100)) });
    }
    if (path.endsWith('/guest-profiles')) return route.fulfill(options.readOnly ? { status: 403, json: { detail: 'Network administrator required' } } : { json: [{ id: 1, name: 'campus', is_active: true, bandwidth_profile: { id: 1, name: 'Campus 5M', upload_limit_bps: 1000000, download_limit_bps: 5000000, mikrotik_rate_limit: '1M/5M' } }] });
    if (path.endsWith('/radius/profiles')) return route.fulfill({ json: [{ id: 1, name: 'campus', is_active: true }] });
    if (path.endsWith('/portal/config')) return route.fulfill({ json: { enable_guest_access: true, guest_policy_mode: 'global', guest_radius_profile_id: 1, guest_password: 'fixture-password', enable_guest_cleanup: true, guest_retention_days: 7 } });
    if (path.endsWith('/nas/page')) return route.fulfill({ json: { items: [], meta: { total: 0, has_more: false, page_size: 100, next_cursor: null } } });
    if (path.endsWith('/terms')) return route.fulfill({ json: { data: { content: 'Fixture terms' } } });
    return route.fulfill({ json: [] });
  });
  return { writes, setRegistryFailure: (failed: boolean) => { failRegistry = failed; } };
}

test('Users and Guests use the same NAS toolbar placement', async ({ page }) => {
  await setup(page);
  const geometry: { x: number; width: number; height: number; afterKpi: number }[] = [];
  for (const [path, label] of [['nas', 'Search NAS devices'], ['users', 'Search RADIUS users'], ['guests', 'Search guest accounts']]) {
    await page.goto(`/cniap/radius/${path}/`);
    const search = page.getByRole('searchbox', { name: label, exact: true });
    await expect(search).toBeVisible();
    geometry.push(await search.evaluate(input => {
      const toolbar = input.parentElement!.parentElement!, section = input.closest('[role="region"]')!.querySelector('section')!;
      const rect = input.getBoundingClientRect();
      return { x: rect.x, width: rect.width, height: rect.height, afterKpi: toolbar.getBoundingClientRect().y - section.getBoundingClientRect().bottom };
    }));
    await search.fill('query');
    await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(search).toHaveValue('');
  }
  for (const actual of geometry.slice(1)) for (const key of ['x', 'width', 'height', 'afterKpi'] as const) expect(Math.abs(actual[key] - geometry[0][key])).toBeLessThanOrEqual(0.5);
});

test('guest creation sends POST with defaults, never PATCH to a fake record', async ({ page }) => {
  const { writes } = await setup(page);
  await page.goto('/cniap/radius/guests/');
  await page.getByRole('button', { name: 'Add guest', exact: true }).click();
  await expect(page.getByLabel('Username', { exact: true })).toBeEnabled();
  await page.getByLabel('Username', { exact: true }).fill('guest_112233');
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('fixture-password');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Create guest account' })).toBeHidden();
  expect(writes).toHaveLength(1); expect(writes[0].method).toBe('POST');
  expect(writes[0].body).toMatchObject({ username: 'guest_112233', groups: ['campus'], password: 'fixture-password' });
  expect(writes[0].body).not.toHaveProperty('id'); expect(writes[0].body).not.toHaveProperty('active_sessions');
});

test('failed creation preserves the dialog and operator input', async ({ page }) => {
  await setup(page, { failCreate: true });
  await page.goto('/cniap/radius/users/');
  await page.getByRole('button', { name: 'Add user', exact: true }).click();
  await page.getByLabel('Username', { exact: true }).fill('new_operator');
  await page.getByLabel('Password', { exact: true }).fill('1234');
  await page.getByRole('button', { name: 'Create account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create RADIUS user' });
  await expect(dialog).toBeVisible(); await expect(dialog.getByRole('alert')).toContainText('Fixture rejected account');
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue('new_operator');
});

test('Apply keeps the editor open and sends a coherent QoS attribute set', async ({ page }) => {
  const { writes } = await setup(page);
  await page.goto('/cniap/radius/users/');
  await page.getByRole('button', { name: 'Edit operator01', exact: true }).click();
  await page.getByLabel('Full name', { exact: true }).fill('');
  await page.getByRole('tab', { name: 'Quotas & QoS' }).click();
  await page.getByLabel('Download limit (Kbps)', { exact: true }).fill('5000');
  await page.getByLabel('Upload limit (Kbps)', { exact: true }).fill('1000');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
  await expect(page.getByRole('dialog', { name: 'Edit account: operator01' })).toBeVisible();
  expect(writes[0].method).toBe('PATCH'); expect(writes[0].body.full_name).toBe('');
  expect(writes[0].body.custom_attributes).toContainEqual({ kind: 'reply', attribute: 'Mikrotik-Rate-Limit', op: ':=', value: '1000k/5000k', is_sensitive: false });
  expect(writes[0].body).not.toHaveProperty('bandwidth_limit_kbps');
});

test('guest CSV contains only visible guests with escaped metadata', async ({ page }) => {
  await setup(page);
  await page.goto('/cniap/radius/guests/');
  await page.getByRole('searchbox', { name: 'Search guest accounts' }).fill('guest_aabb');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export identities' }).click();
  const download = await pending; const csv = await readFile((await download.path())!, 'utf8');
  expect(csv).toContain('guest_aabb'); expect(csv).not.toContain('operator01'); expect(csv).not.toContain('guest_ccdd');
  expect(csv).toContain('"Approved, ""campus"""'); expect(csv).not.toContain('password');
});

test('read-only users keep navigation/export but no mutation or policy controls', async ({ page }) => {
  await setup(page, { readOnly: true });
  await page.goto('/cniap/radius/guests/');
  await expect(page.getByRole('button', { name: 'Inspect guest_aabb' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export identities' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Add guest' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Edit guest_aabb' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Guest access settings' })).toBeHidden();
  await expect(page.locator('table input[type="checkbox"]')).toHaveCount(0);
});

test('failed refresh retains rows and Retry restores a successful state', async ({ page }) => {
  const fixture = await setup(page);
  await page.goto('/cniap/radius/users/');
  await expect(page.getByRole('button', { name: 'Inspect operator01' })).toBeVisible();
  fixture.setRegistryFailure(true);
  await page.getByRole('button', { name: 'Refresh identity registry' }).click();
  await expect(page.getByTestId('user-registry-page').getByRole('alert')).toContainText('last successful snapshot');
  await expect(page.getByRole('button', { name: 'Inspect operator01' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export identities' })).toBeDisabled();
  fixture.setRegistryFailure(false); await page.getByRole('button', { name: 'Retry sync' }).click();
  await expect(page.getByRole('button', { name: 'Export identities' })).toBeEnabled();
});

test('authorization filter means disabled access even with active sessions', async ({ page }) => {
  await setup(page);
  await page.goto('/cniap/radius/guests/');
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('button', { name: 'Disabled', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspect guest_ccdd' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inspect guest_aabb' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Disconnect guest_ccdd' })).toBeEnabled();
});

test('local table pagination exposes records beyond the first page', async ({ page }) => {
  await setup(page, { users: Array.from({ length: 25 }, (_, index) => account(`u${String(index).padStart(2, '0')}`, index + 1)) });
  await page.goto('/cniap/radius/users/');
  await expect(page.getByRole('button', { name: 'Inspect u00' })).toBeVisible();
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspect u10' })).toBeVisible();
  await page.getByRole('button', { name: '50 rows per page' }).click();
  await expect(page.getByRole('button', { name: 'Inspect u24' })).toBeVisible();
});

test('selection is pruned when its accounts leave the visible filter scope', async ({ page }) => {
  await setup(page);
  await page.goto('/cniap/radius/users/');
  await page.getByRole('row').filter({ hasText: 'operator01' }).getByRole('checkbox').press('Space');
  await expect(page.getByRole('region', { name: 'Selected account actions' })).toContainText('1 account selected');
  await page.getByRole('searchbox', { name: 'Search RADIUS users' }).fill('guest_aabb');
  await expect(page.getByRole('region', { name: 'Selected account actions' })).toBeHidden();
});

test('partial batch failures retain only failed account selection', async ({ page }) => {
  const { writes } = await setup(page);
  await page.goto('/cniap/radius/guests/');
  await page.getByRole('row').filter({ hasText: 'guest_aabb' }).getByRole('checkbox').press('Space');
  await page.getByRole('row').filter({ hasText: 'guest_ccdd' }).getByRole('checkbox').press('Space');
  await page.getByRole('button', { name: 'Enable', exact: true }).click();
  await page.getByRole('button', { name: 'Enable accounts', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Selected account actions' })).toContainText('1 account selected');
  expect(writes).toHaveLength(2);
  await expect(page.getByRole('row').filter({ hasText: 'guest_ccdd' }).getByRole('checkbox')).toBeChecked();
});

test('guest settings mask credentials, validate retention, and preserve failed saves', async ({ page }) => {
  await setup(page);
  await page.route('**/api/v1/hotspot/portal/config**', async route => {
    if (route.request().method() === 'PUT') return route.fulfill({ status: 500, json: { detail: 'Fixture policy failure' } });
    return route.fallback();
  });
  await page.goto('/cniap/radius/guests/');
  await page.getByRole('button', { name: 'Guest access settings' }).click();
  await expect(page.getByRole('dialog', { name: 'Guest access settings' })).toContainText('1.00 / 5.00 Mbps');
  await expect(page.getByLabel('Default guest password', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByLabel('Guest retention (days)', { exact: true }).fill('0');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('1 to 365');
  await page.getByLabel('Guest retention (days)', { exact: true }).fill('8');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Fixture policy failure');
  await expect(page.getByRole('dialog', { name: 'Guest access settings' })).toBeVisible();
});

test('pending user import prevents duplicate submission and premature dismissal', async ({ page }) => {
  await setup(page);
  let imports = 0, release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/radius/users/import**', async route => {
    imports++; await held;
    await route.fulfill({ json: { data: { total_rows: 1, created: 1, skipped: 0, failed: 0, errors: [] } } });
  });
  await page.goto('/cniap/radius/users/');
  await page.getByRole('button', { name: 'Batch import identities' }).click();
  await page.getByLabel('Import file', { exact: true }).setInputFiles({ name: 'fixture.csv', mimeType: 'text/csv', buffer: Buffer.from('username,password\r\nfixture,1234') });
  await page.getByRole('button', { name: 'Import accounts', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Import accounts', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Import RADIUS users' })).toBeVisible();
  release();
  await expect(page.getByRole('dialog', { name: 'Import RADIUS users' }).getByRole('status')).toContainText('Created');
  expect(imports).toBe(1);
});

test('full-registry XLSX remains an explicitly labeled Users-only export', async ({ page }) => {
  await setup(page);
  let exports = 0;
  await page.route('**/api/v1/export/users**', async route => { exports++; await route.fulfill({ contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: 'Fixture XLSX bytes' }); });
  await page.goto('/cniap/radius/users/');
  await page.getByRole('button', { name: 'More export formats' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Full user registry · XLSX (up to 10,000)', exact: true }).click();
  expect((await pending).suggestedFilename()).toMatch(/\.xlsx$/); expect(exports).toBe(1);
  await page.goto('/cniap/radius/guests/');
  await expect(page.getByRole('button', { name: 'More export formats' })).toBeHidden();
});

test('realistic registry keeps all row actions visible and long metadata on one line', async ({ page }) => {
  const users = Array.from({ length: 3555 }, (_, index) => ({ ...account(`enterprise_${String(index).padStart(4, '0')}`, index + 1),
    department: index % 5 === 1 ? null : 'D4 - Pengembangan Produk Agroindustri and Extended Enterprise Operations',
    full_name: index % 5 === 1 ? null : 'Long enterprise account display name for density verification',
    created_by: 'guest-auto-registration', active_sessions: index % 150 === 0 ? 1 : 0 }));
  await setup(page, { users });
  await page.goto('/cniap/radius/users/');
  await expect(page.getByText('3,555 accounts synchronized')).toBeVisible();
  const first = page.getByRole('row').filter({ hasText: 'enterprise_0000' });
  const action = first.getByRole('button', { name: 'Delete enterprise_0000' });
  const bounds = await action.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const heights = await page.locator('tbody tr').evaluateAll(rows => rows.slice(0, 10).map(row => row.getBoundingClientRect().height));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  await page.getByRole('spinbutton', { name: 'Go to page' }).fill('356');
  await page.getByRole('spinbutton', { name: 'Go to page' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Inspect enterprise_3554' })).toBeVisible();
  await page.getByRole('button', { name: 'Refresh identity registry' }).click();
  await expect(page.getByRole('button', { name: 'Refresh identity registry' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Inspect enterprise_3554' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search RADIUS users' }).fill('enterprise_0000');
  await expect(page.getByRole('button', { name: 'Inspect enterprise_0000' })).toBeVisible();
});

test('first useful page renders before a delayed full-registry response', async ({ page }) => {
  await setup(page);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const users = Array.from({ length: 3555 }, (_, index) => ({ ...account(`fast_${index}`, index + 1), active_sessions: 0 }));
  await page.route('**/api/v1/radius/users?**', async route => {
    const limit = Number(new URL(route.request().url()).searchParams.get('limit'));
    if (limit === 10000) await held;
    await route.fulfill({ json: users.slice(0, limit) });
  });
  await page.goto('/cniap/radius/users/');
  await expect(page.getByRole('button', { name: 'Inspect fast_0' })).toBeVisible();
  await expect(page.getByText('Loading remaining accounts…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export identities' })).toBeDisabled();
  release();
  await expect(page.getByText('3,555 accounts synchronized')).toBeVisible();
});
