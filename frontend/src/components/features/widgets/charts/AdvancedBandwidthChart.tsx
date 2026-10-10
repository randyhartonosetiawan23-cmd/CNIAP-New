'use client';

import { OperationalLineChart } from '@/components/features/radius/operations/OperationalLineChart';
import { OperationalEmpty } from '@/components/features/radius/operations/OperationalWorkspace';
import { alignedBandwidth, sourceRate } from '@/components/features/radius/operations/bandwidth-series.utils';
import type { AdvancedBandwidthSeries } from '@/services/zabbix-api';

export function AdvancedBandwidthChart({ series, unit }: { series: AdvancedBandwidthSeries; unit?: string | null }) {
  const samples = alignedBandwidth(series);
  const inputs = samples.flatMap(point => point.input == null ? [] : [point.input]), outputs = samples.flatMap(point => point.output == null ? [] : [point.output]);
  return <section data-interface-chart={series.name} className="min-w-0 rounded-none border border-border bg-surface-1">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-surface-0 p-4"><div className="min-w-0"><h3 className="truncate text-[12px] font-semibold" title={series.name}>{series.name}</h3><p className="mt-1 text-[10px] text-muted-foreground">{samples.length} recorded timestamps · {unit ? `Zabbix unit: ${unit}` : 'Units not provided by item metadata'}</p></div><div className="flex flex-wrap gap-4 text-[10px] text-muted-foreground"><span>Peak RX <strong className="ml-1 font-mono text-foreground-secondary">{sourceRate(inputs.length ? Math.max(...inputs) : null,unit)}</strong></span><span>Peak TX <strong className="ml-1 font-mono text-foreground-secondary">{sourceRate(outputs.length ? Math.max(...outputs) : null,unit)}</strong></span></div></div>
    {!samples.length ? <OperationalEmpty title="No recorded interface samples" detail="This interface has no values in the selected window. Missing directions are not represented as zero traffic." /> : <div className="min-w-0 p-3"><OperationalLineChart labels={samples.map(point => new Date(point.time).toLocaleString())} series={[{name:'Interface RX',values:samples.map(point => point.input)},{name:'Interface TX',values:samples.map(point => point.output)}]} height={260} format={value => sourceRate(value,unit)} /></div>}
  </section>;
}
