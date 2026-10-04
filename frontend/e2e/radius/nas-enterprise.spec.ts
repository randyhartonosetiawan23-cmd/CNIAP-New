import { test, expect } from '../fixtures/helpers';

for (const theme of ['midnight', 'dawn']) {
  test.describe(`NAS enterprise workflows — ${theme}`, () => {
    test.beforeEach(async ({ adminPage: page }) => {
      await page.addInitScript((value) => localStorage.setItem('campus-nms-theme', value), theme);
      const nas = {
        id: 1, nasname: '192.0.2.1', shortname: 'Core-Router', type: 'mikrotik', vendor: 'MikroTik',
        is_enabled: true, is_monitored: true, is_online: true, is_snmp_active: true,
        snmp_port: 161, snmp_version: 'v2c', has_secret: true, ports: 0,
        latency_ms: 3, packet_loss: 0, active_sessions: 7, interface_info: {},
        telemetry_channels: { icmp: { state: 'healthy', last_seen: new Date().toISOString() }, snmp: { state: 'healthy' } },
        extra_data: { capabilities: ['icmp', 'snmp', 'radius', 'flow', 'dns'], device_role: 'core_nas' },
      };
      await page.route('**/api/v1/radius/nas/page*', (route) => route.fulfill({ json: {
        items: [nas], meta: { next_cursor: null, has_more: false, total: 1, page_size: 100, snapshot_at: new Date().toISOString() },
      } }));
      await page.route('**/api/v1/radius/nas/1', (route) => route.fulfill({ json: nas }));
      await page.goto('/cniap/radius/nas/', { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'NAS Inventory' })).toBeVisible();
    });

    test('navigates all seven detail sections without a rendering error', async ({ adminPage: page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/api/v1/radius/nas/1/ports/stats?*', (route) => route.fulfill({ json: { nas_id: 1, ports: [] } }));
      await page.route('**/api/v1/radius/nas/1/analytics', (route) => route.fulfill({ json: { nas_id: 1, nasname: '192.0.2.1', unique_users: 1, total_sessions: 1, total_bytes: 42, health: {} } }));
      await page.route('**/api/v1/radius/nas/1/flow-summary?*', (route) => route.fulfill({ json: { nas_id: 1, exporter: '192.0.2.1', window_hours: 24, state: 'inactive', latest_seen: null, bytes: 0, packets: 0, flows: 0, top_sources: [], top_destinations: [], reason: 'no_sample' } }));
      await page.route('**/api/v1/radius/sessions/coa-metrics?*', (route) => route.fulfill({ json: { total: 1, success_rate: 100, avg_latency_ms: 10, failure_count: 0, period_hours: 24 } }));
      await page.route('**/api/v1/radius/nas/192.0.2.1/dns-forensics?*', (route) => route.fulfill({ json: { top_domains: [], recent_logs: [] } }));
      await page.route('**/api/v1/radius/nas/1/outages/current', (route) => route.fulfill({ json: { has_open_outage: false, outage: null } }));
      await page.route('**/api/v1/radius/nas/1/outages?*', (route) => route.fulfill({ json: { items: [], pagination: { total: 0, page: 1, page_size: 20, total_pages: 1 } } }));
      await page.route('**/api/v1/radius/nas/1/sla', (route) => route.fulfill({ json: { nas_id: 1, sla_target_pct: 99.9, periods: [] } }));
      await page.route('**/api/v1/radius/nas/1/service-impact', (route) => route.fulfill({ json: [] }));
      await page.getByText('Core-Router', { exact: true }).click();
      const dialog = page.getByRole('dialog');
      for (const name of ['Overview', 'Interfaces', 'Analytics', 'DNS', 'Inventory', 'Logs', 'Audit & SLA']) {
        await dialog.getByRole('tab', { name, exact: true }).click();
        await expect(dialog.getByRole('heading', { name, exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Close NAS details' })).toBeInViewport({ ratio: 1 });
      }
      expect(errors).toEqual([]);
    });

    test('keeps Add and Import/Export actions within the viewport and locks pending export', async ({ adminPage: page }, testInfo) => {
      await page.getByRole('button', { name: 'Add NAS', exact: true }).click();
      let dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Add NAS registry' })).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('tab', { name: 'Deployment Info' }).click();
      await expect(dialog.getByRole('button', { name: 'Add NAS registry' })).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('button', { name: 'Close NAS editor' }).click();

      await page.getByRole('button', { name: 'Batch import NAS' }).click();
      dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Execute Import' })).toBeInViewport({ ratio: 1 });
      await dialog.getByRole('tab', { name: 'Registry Export' }).click();
      let complete!: () => void;
      await page.route('**/api/v1/radius/nas/export/xlsx', async (route) => {
        await new Promise<void>((resolve) => { complete = resolve; });
        await route.fulfill({ status: 200, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: 'isolated-test-download' });
      });
      await dialog.getByRole('button', { name: 'Generate XLSX Manifest' }).click();
      await expect(dialog.getByRole('button', { name: /Generating export/ })).toBeDisabled();
      await expect(dialog.getByRole('button', { name: 'Close NAS import and export' })).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`transfer-${theme}.png`) });
      await expect.poll(() => typeof complete).toBe('function');
      complete();
      await expect(dialog.getByRole('button', { name: 'Generate XLSX Manifest' })).toBeEnabled();
    });

    test('keeps current incidents available during history failure and exposes accurate SLA and audit notes', async ({ adminPage: page }, testInfo) => {
      const incident = {
        id: 91, nas_id: 1, status: 'acknowledged', severity: 'critical', duration_seconds: 5,
        opened_at: new Date().toISOString(), closed_at: null, primary_signal: 'icmp',
        estimated_cause: 'Uplink interruption', cause_confidence: 0.8, sla_impact_seconds: null,
        evidence_json: {}, maintenance_excluded_seconds: 0,
      };
      let historyFails = true;
      let annotationRequests = 0;
      await page.route('**/api/v1/radius/nas/1/outages/current', (route) => route.fulfill({ json: { has_open_outage: true, outage: incident } }));
      await page.route('**/api/v1/radius/nas/1/outages?*', (route) => historyFails
        ? route.fulfill({ status: 503, json: { detail: 'Isolated history failure' } })
        : route.fulfill({ json: { items: [incident], pagination: { total: 1, page: 1, page_size: 20, total_pages: 1 } } }));
      await page.route('**/api/v1/radius/nas/1/sla', (route) => route.fulfill({ json: {
        nas_id: 1, nasname: '192.0.2.1', sla_target_pct: 99.9,
        periods: [{ period_label: '24h', period_hours: 24, uptime_percentage: 99.994, sla_target_pct: 99.9,
          total_downtime_seconds: 5, total_downtime_hours: 0, total_outage_duration_seconds: 5,
          sla_met: true, outage_count: 1, mttr_seconds: null, mtbf_seconds: null, maintenance_excluded_seconds: 0 }],
      } }));
      await page.route('**/api/v1/radius/nas/1/service-impact', (route) => route.fulfill({ json: [] }));
      await page.route('**/api/v1/radius/nas/outages/91/annotations', (route) => {
        annotationRequests++;
        return route.fulfill({ json: [{ id: 1, outage_id: 91, created_by: 'Duty engineer', action: 'acknowledge',
          created_at: '2026-10-04T00:00:00Z', annotation: 'Uplink investigation started', previous_value: 'open', new_value: 'acknowledged' }] });
      });
      await page.getByText('Core-Router', { exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('tab', { name: 'Audit & SLA' }).click();
      await expect(dialog.getByText('Acknowledged Outage #91')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Resolve', exact: true })).toBeDisabled();
      await expect(dialog.getByRole('button', { name: 'Retry outage history' })).toBeVisible({ timeout: 25000 });
      await expect(dialog.getByText('Acknowledged Outage #91')).toBeVisible();
      historyFails = false;
      await dialog.getByRole('button', { name: 'Retry outage history' }).click();
      await expect(dialog.getByText('INC #91')).toBeVisible();
      expect(annotationRequests).toBe(0);
      await dialog.getByRole('button', { name: 'Audit notes', exact: true }).click();
      await expect(dialog.getByText('Duty engineer')).toBeVisible();
      await expect(dialog.getByRole('link', { name: 'Security Logs' })).toHaveAttribute('href', '/cniap/audit?search=192.0.2.1');
      const uptime = dialog.getByText('99.994%', { exact: true });
      await uptime.scrollIntoViewIfNeeded();
      await expect(uptime).toBeVisible();
      await expect(dialog.getByText('5s', { exact: true }).last()).toBeVisible();
      await expect(dialog.getByText('Budget remaining')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`sla-${theme}.png`) });
      if (theme === 'dawn') {
        const contrast = await uptime.evaluate((element) => {
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
          const context = canvas.getContext('2d')!;
          const luminance = (color: string) => {
            context.clearRect(0, 0, 1, 1); context.fillStyle = color; context.fillRect(0, 0, 1, 1);
            const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
            const channels = [r, g, b].map((value) => { const s = value / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
            return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
          };
          const foreground = luminance(getComputedStyle(element).color);
          const card = element.parentElement!.parentElement!;
          const background = luminance(getComputedStyle(card).backgroundColor);
          return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        });
        expect(contrast).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
}
