// [DATE: 2026-09-02] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for DNS telemetry failure and disabled-state behavior.
// REASON  : DNS request failures were rendered as an empty result, and disabled trackers still invoked the query hook.
// IMPACT  : NAS detail DNS tab operator feedback and request gating.
// REF     : NAS-DNS-TELEMETRY-UI-2026-09-02

import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NasDnsForensics } from './NasDnsForensics';

const useNasDnsForensicsMock = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useRadiusData', () => ({
  useNasDnsForensics: useNasDnsForensicsMock,
}));

vi.mock('@/components/ui/Tooltip', () => {
  const Wrapper = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    Tooltip: Wrapper,
    TooltipContent: Wrapper,
    TooltipProvider: Wrapper,
    TooltipTrigger: Wrapper,
  };
});

vi.mock('@/lib/formatters', () => ({
  formatTime: (value: string) => value,
}));

describe('NasDnsForensics telemetry states', () => {
  beforeEach(() => {
    useNasDnsForensicsMock.mockReset();
  });

  it('shows an explicit unavailable state and exposes retry on query failure', () => {
    const refetch = vi.fn();
    useNasDnsForensicsMock.mockReturnValue({
      data: undefined,
      isError: true,
      isLoading: false,
      isRefetching: false,
      refetch,
    });

    render(<NasDnsForensics nasIp="192.0.2.42" />);

    expect(screen.getByRole('alert')).toHaveTextContent(/dns telemetry unavailable/i);
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('passes disabled state to the query hook before rendering the disabled panel', () => {
    useNasDnsForensicsMock.mockReturnValue({
      data: undefined,
      isError: false,
      isLoading: false,
      isRefetching: false,
      refetch: vi.fn(),
    });

    render(<NasDnsForensics nasIp="192.0.2.42" isEnabled={false} />);

    expect(useNasDnsForensicsMock).toHaveBeenCalledWith('192.0.2.42', '1d', false);
    expect(screen.getByText(/dns resolution tracker is disabled/i)).toHaveClass('text-foreground');
  });
});
