import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SessionMonitor } from './SessionMonitor';
import type { ActiveSession } from '@/services/radius-api';

const capture = vi.hoisted(() => ({ rows: [] as { id: string }[] }));
vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmAction: vi.fn() }) }));
vi.mock('@/components/ui/DataTable', () => ({ DataTable: ({ data }: { data: { id: string }[] }) => { capture.rows = data; return <div />; } }));

describe('Session monitor identity', () => {
  it('keeps identical NAS-local session ids distinct across gateways', () => {
    const base: ActiveSession = { username: 'alice', acct_session_id: 'collision', nas_ip_address: '192.0.2.1',
      framed_ip_address: '198.51.100.1', acct_start_time: '2026-10-04T00:00:00Z', duration_seconds: 60, acct_input_octets: 1, acct_output_octets: 2 };
    render(<SessionMonitor sessions={[base, { ...base, nas_ip_address: '192.0.2.2' }]} loading={false} canWrite
      handleDisconnect={vi.fn()} handleDisconnectMany={vi.fn()} handleBoost={vi.fn()} />);
    expect(new Set(capture.rows.map((row) => row.id)).size).toBe(2);
  });
});
