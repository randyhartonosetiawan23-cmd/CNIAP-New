import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BandwidthProfileModal } from '../qos/BandwidthProfileModal';
import { ProfileCreateModal } from './ProfileCreateModal';
import { bandwidthValues, filterBandwidth, newProfileValues } from './profile-workspace.utils';
import { DEFAULT_BANDWIDTH_FILTERS } from '../qos/bandwidth-inventory.types';
import type { BandwidthProfile } from '@/types';

vi.mock('@/hooks/useConfirmAction', () => ({ useConfirmAction: () => ({ confirmWarning: vi.fn() }) }));
const bandwidth: BandwidthProfile = { id: 7, name: 'Staff-Advanced', description: 'Independent directional rates', upload_limit: 3500000, download_limit: 12750000, upload_burst_limit: 6500000, download_burst_limit: 22000000, upload_burst_threshold: 2000000, download_burst_threshold: 8000000, upload_min_limit: 0, download_min_limit: 1500000, upload_burst_time: 7, download_burst_time: 19, max_data_mb: 4096, priority: 2, created_at: '2026-10-09T00:00:00Z', updated_at: null, created_by: 'fixture' };
describe('Profile/QoS edit regressions', () => {
  it('initializes all QoS edit fields from the record and preserves independent directions', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined), onClose = vi.fn();
    render(<BandwidthProfileModal isOpen initialData={bandwidth} onSubmit={onSubmit} onClose={onClose} isSubmitting={false} />);
    expect(screen.getByRole('spinbutton', { name: 'Download limit (Mbps)' })).toHaveValue(12.75);
    expect(screen.getByRole('spinbutton', { name: 'Upload limit (Mbps)' })).toHaveValue(3.5);
    expect(screen.getByRole('spinbutton', { name: 'Upload burst window (seconds)' })).toHaveValue(7);
    expect(screen.getByRole('spinbutton', { name: 'Download burst window (seconds)' })).toHaveValue(19);
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(bandwidthValues(bandwidth)));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('retains a rejected QoS edit with its values for retry', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Template name already exists')).mockResolvedValue(undefined), onClose = vi.fn();
    render(<BandwidthProfileModal isOpen initialData={bandwidth} onSubmit={onSubmit} onClose={onClose} isSubmitting={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Template name already exists');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('spinbutton', { name: 'Upload burst window (seconds)' })).toHaveValue(7);
    fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
  it('applies priority, burst and rate-range filters instead of ignoring them', () => {
    expect(filterBandwidth([bandwidth], { ...DEFAULT_BANDWIDTH_FILTERS, priorities: [1] })).toEqual([]);
    expect(filterBandwidth([bandwidth], { ...DEFAULT_BANDWIDTH_FILTERS, hasBurst: false })).toEqual([]);
    expect(filterBandwidth([bandwidth], { ...DEFAULT_BANDWIDTH_FILTERS, minDownload: 13000000 })).toEqual([]);
    expect(filterBandwidth([bandwidth], { ...DEFAULT_BANDWIDTH_FILTERS, priorities: [2], minDownload: 12000000, maxDownload: 13000000, hasBurst: true })).toEqual([bandwidth]);
  });
  it('preserves custom attributes in a profile save and locks duplicate requests while pending', async () => {
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const initial = { ...newProfileValues(), name: 'Staff', attributes: [{ kind: 'reply' as const, attribute: 'Reply-Message', op: ':=', value: 'Welcome' }] };
    render(<ProfileCreateModal isOpen initialData={initial} isEditing bwProfiles={[]} onSubmit={onSubmit} onClose={vi.fn()} isSubmitting={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(onSubmit).toHaveBeenCalledOnce(); expect(onSubmit).toHaveBeenCalledWith(initial);
    expect(screen.getByRole('button', { name: 'Close editor' })).toBeDisabled();
    for (const tab of screen.getAllByRole('tab')) expect(tab).toBeDisabled();
    finish(); await waitFor(() => expect(screen.getByRole('button', { name: 'Close editor' })).toBeEnabled());
  });
  it('links each editor tab to a persistent panel and keeps only active controls mounted',()=>{
    render(<ProfileCreateModal isOpen initialData={newProfileValues()} isEditing={false} bwProfiles={[]} onSubmit={vi.fn()} onClose={vi.fn()} isSubmitting={false} />);
    for(const tab of screen.getAllByRole('tab'))expect(document.getElementById(tab.getAttribute('aria-controls')!)).not.toBeNull();
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Identity');
    fireEvent.click(screen.getByRole('tab',{name:'QoS & limits'}));expect(screen.getByRole('tabpanel')).toHaveAccessibleName('QoS & limits');expect(screen.queryByRole('textbox',{name:'Profile name'})).not.toBeInTheDocument();
  });
});
