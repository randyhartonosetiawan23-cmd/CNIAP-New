import { TrendWidget } from '@/components/ui/TrendWidget';
import { Flash, ArrowDown, MeterAlt, Layers, DataBase } from '@/lib/icons/carbon';
import type { BandwidthProfile } from '@/types';
import { formatProfileRate } from './profile-workspace.utils';

export function BandwidthObservabilityGrid({ profiles, loading, available }: { profiles: BandwidthProfile[]; loading: boolean; available: boolean }) {
  const value = (number: number) => available ? number.toLocaleString() : '—';
  const average = profiles.length ? profiles.reduce((total, profile) => total + profile.download_limit, 0) / profiles.length : null;
  return <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">
    <TrendWidget title="Loaded templates" value={value(profiles.length)} icon={<Flash size={16} />} color="neutral" loading={loading} description="Bandwidth inventory" />
    <TrendWidget title="Average download" value={available && average != null ? formatProfileRate(average) : '—'} icon={<ArrowDown size={16} />} color="info" loading={loading} description="Configured limits · loaded" />
    <TrendWidget title="Burst configured" value={value(profiles.filter(profile => profile.download_burst_limit || profile.upload_burst_limit).length)} icon={<MeterAlt size={16} />} color="neutral" loading={loading} description="Transient rate settings" />
    <TrendWidget title="Priority 1" value={value(profiles.filter(profile => profile.priority === 1).length)} icon={<Layers size={16} />} color="neutral" loading={loading} description="Highest configured priority" />
    <TrendWidget title="Quota configured" value={value(profiles.filter(profile => profile.max_data_mb != null && profile.max_data_mb > 0).length)} icon={<DataBase size={16} />} color="neutral" loading={loading} description="Data cap assigned" />
  </div>;
}
