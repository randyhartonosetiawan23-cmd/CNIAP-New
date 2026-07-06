import { describe, expect, it } from 'vitest';
import { deriveZabbixIntegrationDisplay } from './NasDetailModal';
import type { ZabbixHost } from '@/services/zabbix-api';

describe('deriveZabbixIntegrationDisplay', () => {
  it('returns not linked when the NAS has no zabbix host id', () => {
    const display = deriveZabbixIntegrationDisplay(null, null);

    expect(display.value).toBe('Not linked');
    expect(display.status).toBe('warning');
    expect(display.tooltip).toContain('not linked');
  });

  it('shows linked but pending refresh when host id exists without host details', () => {
    const display = deriveZabbixIntegrationDisplay('12345', null);

    expect(display.value).toBe('Linked · 12345');
    expect(display.status).toBe('warning');
    expect(display.tooltip).toContain('has not refreshed yet');
  });

  it('maps available hosts to success and unavailable hosts to danger', () => {
    const availableHost: ZabbixHost = {
      hostid: '101',
      host: 'nas-101',
      name: 'NAS 101',
      status: '0',
      available: '1',
      groups: [],
    };

    const unavailableHost: ZabbixHost = {
      ...availableHost,
      hostid: '102',
      status: '0',
      available: '2',
    };

    expect(deriveZabbixIntegrationDisplay('101', availableHost)).toMatchObject({
      value: 'Linked · Available',
      status: 'success',
    });

    expect(deriveZabbixIntegrationDisplay('102', unavailableHost)).toMatchObject({
      value: 'Linked · Unavailable',
      status: 'danger',
    });
  });
});
