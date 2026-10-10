import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const fixture=vi.hoisted(()=>({permissions:['radius:read'],api:{user:vi.fn(),sessions:vi.fn(),usage:vi.fn(),quotas:vi.fn(),devices:vi.fn(),domains:vi.fn(),accounting:vi.fn()}}));
vi.mock('@/services/radius-workspace-api',()=>({radiusWorkspaceApi:fixture.api}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:1,permissions:fixture.permissions},loading:false,hasPermission:(value:string)=>fixture.permissions.includes(value)})}));
vi.mock('@/context/ToastContext',()=>({useToast:()=>({showSuccess:vi.fn()})}));
vi.mock('@/lib/next-compat',()=>({useParams:()=>({username:'alice'}),useRouter:()=>({push:vi.fn()})}));
vi.mock('@/components/features/radius/CoAAuditLog',()=>({CoAAuditLog:()=>null}));
import UserForensicPage from './page';
const mount=()=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><UserForensicPage /></QueryClientProvider>);
beforeEach(()=>{vi.clearAllMocks();fixture.permissions=['radius:read'];fixture.api.user.mockResolvedValue({username:'alice',is_active:true,active_sessions:0,groups:['Staff'],bandwidth_limit_kbps:10000,upload_limit_kbps:3500,full_name:null,department:null,comment:null});fixture.api.sessions.mockResolvedValue([]);fixture.api.usage.mockResolvedValue({total_bytes_in:0,total_bytes_out:0,total_sessions:0,total_duration_seconds:0});fixture.api.quotas.mockResolvedValue({});fixture.api.devices.mockResolvedValue([]);fixture.api.domains.mockResolvedValue([]);fixture.api.accounting.mockResolvedValue({items:[],total:0});});
describe('User detail lifecycle and permission regressions',()=>{
  it('has a proper identity heading, decimal rate units, and read-only controls',async()=>{
    mount();expect(await screen.findByRole('heading',{name:'User: alice'})).toBeInTheDocument();
    expect(await screen.findByText('10 Mbps')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Disconnect all'})).not.toBeInTheDocument();expect(screen.queryByText('Unlimited')).not.toBeInTheDocument();
  });
  it('renders retryable account failure rather than an endless skeleton',async()=>{
    fixture.api.user.mockRejectedValue(new Error('Account unavailable'));mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Account could not be synchronized');
    expect(screen.getByRole('button',{name:'Retry account'})).toBeInTheDocument();expect(screen.getByText('Account unavailable')).toBeInTheDocument();
  });
  it('loads domain and accounting data only when the operator opens their view',async()=>{
    mount();await screen.findByText('10 Mbps');expect(fixture.api.domains).not.toHaveBeenCalled();expect(fixture.api.accounting).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab',{name:'Accounting history'}));await waitFor(()=>expect(fixture.api.accounting).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('tab',{name:'Domain activity'}));await waitFor(()=>expect(fixture.api.domains).toHaveBeenCalledOnce());
  });
});
