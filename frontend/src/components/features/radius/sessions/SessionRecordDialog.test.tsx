import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SessionRecordDialog } from './SessionRecordDialog';
import type { SessionDevice } from './session-utils';

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ hasPermission: () => true }) }));
describe('Device record IP provenance', () => {
  it('does not treat the backend last-device-IP projection as a NAS registry target', () => {
    const device = { id: 1, mac_address: 'AA:BB:CC:DD:EE:FF', hostname: 'Scanner-1', identity_username: 'alice', is_blocked: false, last_nas_ip: '198.51.100.21' } as SessionDevice;
    render(<SessionRecordDialog record={{ kind: 'device', data: device }} onClose={vi.fn()} />);
    expect(screen.queryByRole('link', { name: 'NAS registry' })).toBeNull();
    expect(screen.getByText('Last recorded IP')).toBeInTheDocument();
    expect(screen.getByText('198.51.100.21')).toBeInTheDocument();
  });
});
