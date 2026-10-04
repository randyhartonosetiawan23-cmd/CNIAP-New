import { afterEach, describe, expect, it, vi } from 'vitest';
import exportService from './export-api';

const api = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('@/lib/api-client', () => ({ getToken: () => 'isolated-token', apiFetch: api.fetch }));

describe('Session export routing', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('uses the shared base-path-aware API client for authenticated exports', async () => {
    const blob = new Blob(['username\nalice']);
    api.fetch.mockResolvedValue(blob);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => blob }));
    class TestURL extends URL {
      static createObjectURL() { return 'blob:session-export'; }
      static revokeObjectURL() {}
    }
    vi.stubGlobal('URL', TestURL);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await exportService.exportSessions({ activeOnly: true, format: 'csv' });
    expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/export\/sessions\?/), expect.objectContaining({ responseType: 'blob' }));
  });
});
