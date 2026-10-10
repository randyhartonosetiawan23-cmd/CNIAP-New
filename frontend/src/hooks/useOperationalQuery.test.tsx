import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { useState } from 'react';
const identity=vi.hoisted(()=>({id:1,permissions:['audit:read'] as string[]}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:identity.id,permissions:identity.permissions},loading:false,hasPermission:(value:string)=>identity.permissions.includes(value)})}));
import { useOperationalQuery, useOperationalRefresh } from './useOperationalQuery';
const Wrapper=({children}:{children:ReactNode})=>{const[client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false}}}));return <QueryClientProvider client={client}>{children}</QueryClientProvider>;};
describe('Operational read guards and principal-scoped cache',()=>{
  it('does not send a protected request when manually refetched without permission',async()=>{
    identity.id=1;identity.permissions=[];const read=vi.fn().mockResolvedValue('secret');
    const {result}=renderHook(()=>useOperationalQuery(['audit'],'audit:read',read),{wrapper:Wrapper});
    let message:string|undefined;
    await act(async()=>{const snapshot=await result.current.refetch();message=snapshot.error?.message;});
    expect(read).not.toHaveBeenCalled();expect(message).toContain('audit:read');
  });
  it('does not reuse the previous principal snapshot for the next authorized principal',async()=>{
    identity.id=1;identity.permissions=['audit:read'];const read=vi.fn().mockResolvedValueOnce('principal-one').mockResolvedValueOnce('principal-two');
    const {result,rerender}=renderHook(()=>useOperationalQuery(['audit'],'audit:read',read),{wrapper:Wrapper});
    await waitFor(()=>expect(result.current.data).toBe('principal-one'));
    identity.id=2;rerender();expect(result.current.data).not.toBe('principal-one');await waitFor(()=>expect(result.current.data).toBe('principal-two'));expect(read).toHaveBeenCalledTimes(2);
  });
  it('refreshes a managed audit panel using the same identity-scoped cache as its collection hook',async()=>{
    identity.id=1;identity.permissions=['audit:read'];const read=vi.fn().mockResolvedValueOnce('before-refresh').mockResolvedValueOnce('after-refresh');
    const {result}=renderHook(()=>({query:useOperationalQuery(['coa-audit','account'],'audit:read',read),refresh:useOperationalRefresh('coa-audit','audit:read')}),{wrapper:Wrapper});
    await waitFor(()=>expect(result.current.query.data).toBe('before-refresh'));
    await act(async()=>{await result.current.refresh();});
    await waitFor(()=>expect(result.current.query.data).toBe('after-refresh'));expect(read).toHaveBeenCalledTimes(2);
  });
});
