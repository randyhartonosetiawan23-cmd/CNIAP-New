import { OperationalLineChart } from './OperationalLineChart';
import { OperationalEmpty } from './OperationalWorkspace';
import { formatOperationalBytes } from './radius-operations.utils';
import type { NetworkUsageTrend } from '@/services/radius-api';

export function OperationalUsageChart({ points, loading }: { points?: NetworkUsageTrend[]; loading: boolean }) {
  if (loading) return <div role="status" className="flex h-64 items-center justify-center text-[11px] text-muted-foreground">Loading recorded traffic…</div>;
  const samples = (points ?? []).filter(point => Number.isFinite(new Date(point.time).getTime())).sort((a,b) => new Date(a.time).getTime() - new Date(b.time).getTime());
  if (!samples.length) return <OperationalEmpty title="No recorded traffic samples" detail="No successful samples are available for the selected NAS and time window." />;
  return <div className="min-w-0 p-3"><p className="mb-2 text-[10px] text-muted-foreground">{samples.length} recorded daily buckets · missing buckets are not filled with invented values.</p><OperationalLineChart series={[{ name: 'Recorded download', values: samples.map(point => Number.isFinite(point.download) ? point.download : null) }, { name: 'Recorded upload', values: samples.map(point => Number.isFinite(point.upload) ? point.upload : null) }]} labels={samples.map(point => new Date(point.time).toLocaleDateString())} height={280} format={formatOperationalBytes} /></div>;
}
