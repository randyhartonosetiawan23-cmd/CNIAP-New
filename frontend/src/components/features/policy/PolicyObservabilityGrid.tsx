import { TrendWidget } from '@/components/ui/TrendWidget';
import { Security, Checkmark, Flash, Chemistry, Globe } from '@/lib/icons/carbon';
import type { PolicyStats } from '@/services/policy-api';

export function PolicyObservabilityGrid({ stats, loading }: { stats?: PolicyStats; loading: boolean }) {
  const value = (number?: number) => number == null ? '—' : number.toLocaleString();
  return <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">
    <TrendWidget title="Reported rules" value={value(stats?.total_rules)} icon={<Security size={16} />} color="neutral" loading={loading} description="Server registry statistics" />
    <TrendWidget title="Enabled rules" value={value(stats?.active_rules)} icon={<Checkmark size={16} />} color="success" loading={loading} description="Configuration enabled" />
    <TrendWidget title="Recorded hits" value={value(stats?.total_hits)} icon={<Flash size={16} />} color="info" loading={loading} description="Cumulative persisted count" />
    <TrendWidget title="A/B configured" value={value(stats?.ab_tests_running)} icon={<Chemistry size={16} />} color="neutral" loading={loading} description="Server-reported experiments" />
    <TrendWidget title="Configured scopes" value={stats ? Object.keys(stats.scopes_distribution).length : '—'} icon={<Globe size={16} />} color="neutral" loading={loading} description="Policy execution domains" />
  </div>;
}
