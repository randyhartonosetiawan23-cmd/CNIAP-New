// [DATE: 2026-09-14] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the public portal terms request and restored login variants.
// REASON  : The login page requested a retired versioned route while the backend exposes the public portal contract outside /api/v1.
// IMPACT  : Login legal-content loading and preservation of local/LDAP and SAML authentication choices.
// REF     : FRONTEND-DEGRADATION-RECOVERY-2026-09-14

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

const fetchMock = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    login: vi.fn(),
    submitMfaCode: vi.fn(),
    cancelMfa: vi.fn(),
    mfaChallenge: null,
    user: null,
    loading: false,
  }),
}));

describe('LoginPage public contracts', () => {
  beforeEach(() => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ data: { content: 'Authoritative portal terms' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('loads terms from the unversioned public portal endpoint', async () => {
    render(<LoginPage />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/cniap/api/public/portal/terms');
    });
  });

  it('preserves local or LDAP and SAML authentication choices', () => {
    render(<LoginPage />);

    expect(screen.getByRole('tab', { name: /local \/ ldap/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /campus sso \(saml\)/i })).toBeInTheDocument();
  });

  it('exposes authentication methods as keyboard-navigable tabs', () => {
    render(<LoginPage />);

    const credentialsTab = screen.getByRole('tab', { name: /local \/ ldap/i });
    const ssoTab = screen.getByRole('tab', { name: /campus sso \(saml\)/i });

    expect(credentialsTab).toHaveAttribute('aria-controls', 'auth-panel-credentials');
    expect(credentialsTab).toHaveAttribute('aria-selected', 'true');
    expect(ssoTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'auth-tab-credentials');

    fireEvent.keyDown(credentialsTab, { key: 'ArrowRight' });

    expect(ssoTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'auth-tab-sso');
  });
});
