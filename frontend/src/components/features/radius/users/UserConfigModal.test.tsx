import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RadiusUser } from '@/services/radius-api';
import { UserConfigModal } from './UserConfigModal';

vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmWarning: vi.fn() }) }));

describe('Account editor save lifecycle', () => {
  it('creates from guest defaults with an editable username and required password', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn();
    render(<UserConfigModal isOpen kind="guests" editingUser={null} initialValues={{ username: 'guest_', password: '1234' }} profiles={[]} onSubmit={onSubmit} onClose={onClose} isSubmitting={false} />);
    expect(screen.getByLabelText('Username')).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'guest_aabb' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ username: 'guest_aabb', password: '1234' })));
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
  });
  it('keeps failed saves open and dirty so the operator can retry', async () => {
    const onSubmit = vi.fn().mockRejectedValue(Error('Rejected by server')), onClose = vi.fn();
    render(<UserConfigModal isOpen editingUser={null} profiles={[]} onSubmit={onSubmit} onClose={onClose} isSubmitting={false} />);
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'operator' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Rejected by server'));
    expect(onClose).not.toHaveBeenCalled(); expect(screen.getByLabelText('Username')).toHaveValue('operator');
  });
  it('applies an edit without closing or clearing a changed quota', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn();
    render(<UserConfigModal isOpen editingUser={{ username: 'operator', groups: [], custom_attributes: [], data_quota_mb: 10 } as unknown as RadiusUser} profiles={[]} onSubmit={onSubmit} onClose={onClose} isSubmitting={false} />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Account & policies' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Quotas & QoS' })).toHaveFocus();
    fireEvent.change(screen.getByLabelText('Data quota (MB/month)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ data_quota_mb: 0 })));
    expect(onClose).not.toHaveBeenCalled();
  });
});
