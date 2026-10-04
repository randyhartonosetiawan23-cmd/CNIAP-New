import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NasServiceImpactPanel } from './NasServiceImpactPanel';

const state = vi.hoisted(() => ({ data: undefined, isLoading: false, error: new Error('offline'), refetch: vi.fn() }));

vi.mock('@/hooks/useNasOutageData', () => ({ useNasServiceImpact: () => state }));

describe('NasServiceImpactPanel', () => {
  it('offers the same in-place recovery as the adjacent SLA panel', () => {
    render(<NasServiceImpactPanel nasId={42} />);

    expect(screen.getByRole('alert')).toHaveTextContent(/failed to load service impact records/i);
    fireEvent.click(screen.getByRole('button', { name: 'Retry service impact records' }));
    expect(state.refetch).toHaveBeenCalledOnce();
  });
});
