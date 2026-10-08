import { fireEvent, render, screen } from '@testing-library/react';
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

describe('Record evidence layout and copy feedback', () => {
  it('groups hardware and authorization without duplicating fields', () => {
    const device = { id: 1, mac_address: 'AA:BB:CC:DD:EE:FF', hostname: 'Scanner-1', identity_username: 'alice', is_blocked: false } as SessionDevice;
    render(<SessionRecordDialog record={{ kind: 'device', data: device }} onClose={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Hardware identity' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Authorization evidence' })).toBeInTheDocument();
    expect(screen.getAllByText('MAC', { exact: true })).toHaveLength(1);
    expect(screen.getAllByText('Authorization', { exact: true })).toHaveLength(1);
  });
  it('copies the exact identifier and reports failure truthfully', async () => {
    const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      const device = { id: 1, mac_address: 'AA:BB:CC:DD:EE:FF', is_blocked: false } as SessionDevice;
      render(<SessionRecordDialog record={{ kind: 'device', data: device }} onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Copy MAC' }));
      expect(await screen.findByText('Could not copy MAC')).toBeInTheDocument();
      expect(writeText).toHaveBeenCalledWith('AA:BB:CC:DD:EE:FF');
      expect(screen.queryByText('MAC copied')).toBeNull();
    } finally {
      if (previous) Object.defineProperty(navigator, 'clipboard', previous);
      else Reflect.deleteProperty(navigator, 'clipboard');
    }
  });
});
