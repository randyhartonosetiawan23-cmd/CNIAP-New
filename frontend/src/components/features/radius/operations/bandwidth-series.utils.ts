import type { AdvancedBandwidthSeries } from '@/services/zabbix-api';

export function interfaceUnit(name: string, items: { name: string; key_: string; units?: string }[] | undefined): string | null {
  const units = new Set((items ?? []).filter(item => /net\.if\.(in|out)/i.test(item.key_) && item.name.replace('Interface ', '').split(':')[0].trim().replace('()', '').trim() === name).map(item => item.units).filter((value): value is string => !!value));
  return units.size === 1 ? [...units][0] : null;
}
export function sourceRate(value: number | null | undefined, unit?: string | null): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (unit === 'bps') return `${(value / 1000000).toLocaleString(undefined,{ maximumFractionDigits:3 })} Mbps`;
  if (unit === 'Bps' || unit === 'B/s') return `${(value / 1048576).toLocaleString(undefined,{ maximumFractionDigits:3 })} MiB/s`;
  return `${value.toLocaleString(undefined,{ maximumFractionDigits:3 })} ${unit || 'source units'}`;
}
export function alignedBandwidth(series: AdvancedBandwidthSeries) {
  const values = new Map<number, { time:number; input:number | null; output:number | null }>();
  for (const [direction, points] of [['input',series.in],['output',series.out]] as const) for (const point of points) {
    if (!Number.isFinite(point.timestamp) || !Number.isFinite(point.value)) continue;
    const row = values.get(point.timestamp) ?? { time:point.timestamp,input:null,output:null };
    row[direction] = point.value; values.set(point.timestamp,row);
  }
  return [...values.values()].sort((a,b) => a.time-b.time);
}
