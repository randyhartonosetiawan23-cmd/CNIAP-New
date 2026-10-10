import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ permissions:['radius:read','radius:write','audit:read'], api:{stats:vi.fn(),nasHealth:vi.fn(),sla:vi.fn(),failedLogins:vi.fn(),coa:vi.fn(),distribution:vi.fn(),trends:vi.fn()} }));
vi.mock('@/services/radius-workspace-api',()=>({radiusWorkspaceApi:fixture.api}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:{id:1,permissions:fixture.permissions},loading:false,hasPermission:(value:string)=>fixture.permissions.includes(value)})}));
vi.mock('@/context/ToastContext',()=>({useToast:()=>({showSuccess:vi.fn(),showError:vi.fn()})}));
vi.mock('@/components/features/radius/operations/OperationalUsageChart',()=>({OperationalUsageChart:()=>null}));
vi.mock('@/lib/next-compat',()=>({useRouter:()=>({push:vi.fn(),replace:vi.fn()}),usePathname:()=>'/radius',useSearchParams:()=>new URLSearchParams()}));
import RadiusDashboardPage from './page';
const mount=()=>render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><RadiusDashboardPage /></QueryClientProvider>);
beforeEach(()=>{
  vi.clearAllMocks(); fixture.permissions=['radius:read','radius:write','audit:read'];
  fixture.api.stats.mockResolvedValue({total_users:12,active_sessions:2,today_bandwidth_bytes:1048576,today_bandwidth_mib:1});
  fixture.api.nasHealth.mockResolvedValue({total:0,results:[]}); fixture.api.sla.mockResolvedValue({monitored_nas:0,sla_target_pct:99.9,overall_uptime_24h:100,overall_uptime_7d:100,overall_uptime_30d:100,within_sla_24h:0,within_sla_7d:0,within_sla_30d:0});
  fixture.api.failedLogins.mockResolvedValue([]);fixture.api.coa.mockResolvedValue({total:0,success_rate:100,avg_latency_ms:null,failure_count:0});fixture.api.distribution.mockResolvedValue([]);fixture.api.trends.mockResolvedValue([]);
});
describe('RADIUS overview recovery and truthful metrics',()=>{
  it('preserves successful statistics during SLA failure and allows explicit retry',async()=>{
    fixture.api.sla.mockRejectedValueOnce(new Error('SLA unavailable'));mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('NAS SLA summary could not be synchronized');
    expect(await screen.findByText('12',{exact:true})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Retry nas sla summary'}));
    await waitFor(()=>expect(fixture.api.sla).toHaveBeenCalledTimes(2));
  });
  it('does not invent authentication success, latency, or compliance from zero samples',async()=>{
    mount();expect(await screen.findByText('No request samples')).toBeInTheDocument();
    expect(screen.queryByText('99.8%')).not.toBeInTheDocument();expect(screen.queryByText('12 ms')).not.toBeInTheDocument();expect(screen.queryByText('100.000%')).not.toBeInTheDocument();
  });
  it('refreshes every independent data panel rather than only the first statistics queries',async()=>{
    mount();await screen.findByText('No request samples');
    await waitFor(()=>expect(screen.getByRole('button',{name:'Refresh radius dashboard'})).toBeEnabled());
    fireEvent.click(screen.getByRole('button',{name:'Refresh radius dashboard'}));
    await waitFor(()=>{for(const fn of Object.values(fixture.api))expect(fn).toHaveBeenCalledTimes(2);});
  });
  it('does not issue protected requests when access is denied',()=>{
    fixture.permissions=[];mount();expect(screen.getByRole('alert')).toHaveTextContent('RADIUS read permission');for(const fn of Object.values(fixture.api))expect(fn).not.toHaveBeenCalled();
  });
  it('keeps radius-only dashboards healthy without requesting audit-restricted CoA metrics',async()=>{
    fixture.permissions=['radius:read'];mount();
    expect(await screen.findByText('CoA metrics require audit access')).toBeInTheDocument();
    await waitFor(()=>expect(screen.getByRole('button',{name:'Refresh radius dashboard'})).toBeEnabled());
    expect(screen.getByText('API active')).toBeInTheDocument();expect(fixture.api.coa).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'Refresh radius dashboard'}));
    await waitFor(()=>expect(fixture.api.stats).toHaveBeenCalledTimes(2));expect(fixture.api.coa).not.toHaveBeenCalled();
  });
});
