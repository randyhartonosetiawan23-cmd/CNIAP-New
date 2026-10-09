import { test, expect, type Page } from '@playwright/test';

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0YWJsZS1yZXZpZXciLCJleHAiOjQxMDI0NDQ4MDB9.fixture';
const rows = [
  { id: 1, username: '196205041987031018', full_name: 'Campus staff account with a descriptive professional name', department: 'Prodi Teknologi Rekayasa Konstruksi Jalan dan Jembatan', groups: ['Tendik'], active_sessions: 0 },
  { id: 2, username: 'guest_0207262D6170', full_name: null, department: null, groups: ['Guest'], active_sessions: 1 },
  { id: 3, username: '196806171997022004', full_name: 'Campus accounting staff', department: 'Prodi Akuntansi', groups: ['Tendik'], active_sessions: 0 },
  { id: 4, username: 'guest_0214A8F73392', full_name: null, department: null, groups: ['Guest'], active_sessions: 0 },
].map(row => ({ ...row, comment: 'Reviewed directory account', is_active: true, custom_attributes: [], created_at: '2026-10-02T00:00:00Z', created_by: row.username.startsWith('guest_') ? 'guest-auto-registration' : 'directory-admin', total_usage_30d: 123456789 }));

async function setup(page: Page) {
  await page.addInitScript(token => { localStorage.setItem('campus_nms_token', token); localStorage.setItem('campus-nms-theme', 'midnight'); }, token);
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()), path = url.pathname.replace(/\/$/, '');
    if (path.endsWith('/auth/me')) return route.fulfill({ json: { user: { id: 1, username: 'Table reviewer', role_slug: 'net_ops', permissions: ['radius:read', 'radius:write'], is_superuser: false, require_password_change: false } } });
    if (path.endsWith('/radius/users')) return route.fulfill({ json: rows.filter(row => !url.searchParams.get('q') || row.username.includes(url.searchParams.get('q')!)) });
    if (path.endsWith('/radius/profiles') || path.endsWith('/guest-profiles')) return route.fulfill({ json: [{ id: 1, name: 'Guest' }, { id: 2, name: 'Tendik' }] });
    if (path.endsWith('/portal/config')) return route.fulfill({ json: { enable_guest_access: true, guest_policy_mode: 'global', guest_radius_profile_id: 1, guest_password: 'fixture-password', enable_guest_cleanup: true, guest_retention_days: 7 } });
    if (path.endsWith('/terms')) return route.fulfill({ json: { data: { content: 'Table review terms' } } });
    return route.fulfill({ json: [] });
  });
}

test('selection boxes align and sticky actions preserve zebra, hover and selected surfaces', async ({ page }) => {
  await setup(page);
  for (const view of ['users', 'guests']) {
    await page.goto(`/cniap/radius/${view}/`);
    await expect(page.getByRole('button', { name: `Inspect ${view === 'users' ? rows[0].username : rows[1].username}`, exact: true })).toBeVisible();
    const header = page.getByRole('checkbox', { name: 'Select all rows on this page' });
    const cells = page.locator('tbody tr').filter({ has: page.getByRole('checkbox') });
    const geometry = await header.evaluate(input => {
      const box = input.closest('label')!.querySelector('input + div')!.getBoundingClientRect();
      return { center: box.x + box.width / 2, width: input.closest('th')!.getBoundingClientRect().width };
    });
    const center = await cells.first().getByRole('checkbox').evaluate(input => {
      const box = input.closest('label')!.querySelector('input + div')!.getBoundingClientRect(); return box.x + box.width / 2;
    });
    expect(Math.abs(center - geometry.center)).toBeLessThanOrEqual(0.5);
    expect(geometry.width).toBeGreaterThanOrEqual(56);
    const surfaces = await cells.evaluateAll(items => items.slice(0, 2).map(row => ({ row: getComputedStyle(row).backgroundColor, action: getComputedStyle(row.lastElementChild!).backgroundColor })));
    expect(surfaces[0].row).not.toBe(surfaces[1].row);
    for (const surface of surfaces) expect(surface.action).toBe(surface.row);
    await cells.first().hover();
    const hovered = await cells.first().evaluate(row => ({ row: getComputedStyle(row).backgroundColor, action: getComputedStyle(row.lastElementChild!).backgroundColor }));
    expect(hovered.action).toBe(hovered.row);
    await page.mouse.move(0, 0);
    await cells.first().getByRole('checkbox').press('Space');
    await expect(cells.first().getByRole('checkbox')).toBeChecked();
    const selected = await cells.first().evaluate(row => ({ row: getComputedStyle(row).backgroundColor, action: getComputedStyle(row.lastElementChild!).backgroundColor }));
    expect(selected.action).toBe(selected.row);
  }
});

test('account metadata has separate lines and delete stays neutral until hover or focus', async ({ page }) => {
  await setup(page);
  await page.goto('/cniap/radius/users/');
  const record = page.getByRole('row').filter({ hasText: rows[0].username });
  await expect(record.getByText(rows[0].full_name!, { exact: true })).toBeVisible();
  await expect(record.getByText(rows[0].department!, { exact: true })).toBeVisible();
  const boxes = await record.evaluate(row => [...row.querySelectorAll('[data-account-metadata]')].map(element => element.getBoundingClientRect().y));
  expect(boxes).toHaveLength(2); expect(boxes[1]).toBeGreaterThan(boxes[0]);
  const remove = record.getByRole('button', { name: `Delete ${rows[0].username}`, exact: true });
  const edit = record.getByRole('button', { name: `Edit ${rows[0].username}`, exact: true });
  const idle = await remove.evaluate(element => getComputedStyle(element).color);
  expect(idle).toBe(await edit.evaluate(element => getComputedStyle(element).color));
  if (!test.info().project.use.isMobile) {
    await remove.hover();
    await expect.poll(() => remove.evaluate(element => getComputedStyle(element).color)).not.toBe(idle);
  }
});
