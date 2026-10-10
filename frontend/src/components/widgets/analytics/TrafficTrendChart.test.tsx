import { render,screen } from '@testing-library/react';
import { describe,expect,it,vi } from 'vitest';
const capture=vi.hoisted(()=>({series:undefined as unknown,options:undefined as{enabled?:boolean}|undefined}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({hasPermission:()=>true})}));
vi.mock('@/hooks/useOperationalQuery',()=>({useOperationalQuery:(_key:unknown,_permission:unknown,_read:unknown,options:{enabled?:boolean})=>{capture.options=options;return{data:[{time:'2026-10-01T00:00:00Z',upload:0,download:100},{time:'2026-10-03T00:00:00Z',upload:50,download:200}],isLoading:false,isError:false,isFetching:false,refetch:vi.fn()};}}));
vi.mock('@/components/features/radius/operations/OperationalLineChart',()=>({OperationalLineChart:({series}:{series:unknown})=>{capture.series=series;return <div data-testid="actual-samples"/>;}}));
vi.mock('@/components/ui/DateRangePicker',()=>({DateRangePicker:()=>null}));
import { TrafficTrendChart } from './TrafficTrendChart';
describe('Nested NAS traffic widget contract',()=>{
 it('uses reported samples without filling absent dates or declaring live connectivity',()=>{
  render(<TrafficTrendChart nasIp="192.0.2.1" showControls={false}/>);
  expect(screen.getByTestId('actual-samples')).toBeInTheDocument();expect(capture.series).toEqual([{name:'Recorded download',values:[100,200]},{name:'Recorded upload',values:[0,50]}]);
  expect(screen.getByText(/2 reported day buckets/)).toBeInTheDocument();expect(screen.queryByText('Connected')).not.toBeInTheDocument();expect(screen.queryByText('127.0.0.1')).not.toBeInTheDocument();
 });
 it('does not request an unsupported user-scoped network trend',()=>{
  render(<TrafficTrendChart username="alice"/>);expect(capture.options?.enabled).toBe(false);expect(screen.getByText('Scoped traffic timeline unavailable')).toBeInTheDocument();
 });
});
