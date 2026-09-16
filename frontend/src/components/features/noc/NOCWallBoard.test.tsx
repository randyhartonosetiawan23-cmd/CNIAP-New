// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add outage and placeholder regression coverage for the NOC wallboard.
// REASON  : Failed Zabbix requests appeared as 100% health while non-functional view tabs displayed placeholder copy.
// IMPACT  : NOC wallboard degraded-state and operational-content tests only.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api-client', () => ({
  apiFetch: vi.fn().mockRejectedValue(new Error('offline')),
}));

import { NOCWallBoard } from '@/components/features/noc/NOCWallBoard';

describe('NOCWallBoard', () => {
  it('shows unavailable operational metrics when Zabbix is offline', async () => {
    render(<NOCWallBoard refreshInterval={30} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/wallboard data unavailable/i);
    expect(screen.getAllByText('N/A')).toHaveLength(5);
    expect(screen.getByText('Never')).toBeInTheDocument();
    expect(screen.queryByText(/will be displayed here/i)).not.toBeInTheDocument();
  });
});
