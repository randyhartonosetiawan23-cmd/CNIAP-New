import { beforeEach, describe, expect, it, vi } from 'vitest';
const fetcher=vi.hoisted(()=>vi.fn());vi.mock('@/lib/api-client',()=>({apiFetch:fetcher}));
import { radiusWorkspaceApi } from './radius-workspace-api';
beforeEach(()=>fetcher.mockReset());
describe('Live accounting collection contract',()=>{
  it('requests supported username/limit/offset fields without claiming a date filter',async()=>{
    const signal=new AbortController().signal;fetcher.mockResolvedValue({items:[{radacctid:42}],total:100,meta:{total:100}});
    const result=await radiusWorkspaceApi.accounting('account/name',signal);
    const [path,options]=fetcher.mock.calls[0];const url=new URL('https://fixture'+path);
    expect(url.searchParams.get('username')).toBe('account/name');expect(url.searchParams.has('start_date')).toBe(false);expect(url.searchParams.get('limit')).toBe('200');expect(options.signal).toBe(signal);expect(result.items[0].id).toBe(42);expect(result.total).toBe(100);
  });
  it('rejects malformed paginated payloads rather than rendering an inferred count',async()=>{
    fetcher.mockResolvedValue({items:[],meta:{}});await expect(radiusWorkspaceApi.accounting('alice',new AbortController().signal)).rejects.toThrow('invalid paginated');
  });
});
