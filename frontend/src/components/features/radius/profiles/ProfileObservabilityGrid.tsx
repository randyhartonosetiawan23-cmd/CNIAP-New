import { TrendWidget } from '@/components/ui/TrendWidget';
import { Layers, Checkmark, Locked, Flash, Calendar } from '@/lib/icons/carbon';
import type { RadiusProfile } from '@/types';

export function ProfileObservabilityGrid({ profiles, loading, available }: { profiles: RadiusProfile[]; loading: boolean; available: boolean }) {
  const value = (number: number) => available ? number.toLocaleString() : '—';
  const enabled = profiles.filter(profile => profile.is_active).length;
  return <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">
    <TrendWidget title="Loaded profiles" value={value(profiles.length)} icon={<Layers size={16} />} color="neutral" loading={loading} description="RADIUS group inventory" />
    <TrendWidget title="Enabled profiles" value={value(enabled)} icon={<Checkmark size={16} />} color="success" loading={loading} description="Configuration enabled" />
    <TrendWidget title="Disabled profiles" value={value(profiles.length - enabled)} icon={<Locked size={16} />} color="neutral" loading={loading} description="Configuration disabled" />
    <TrendWidget title="QoS linked" value={value(profiles.filter(profile => profile.bandwidth_profile_id != null).length)} icon={<Flash size={16} />} color="info" loading={loading} description="Bandwidth template assigned" />
    <TrendWidget title="Scheduled profiles" value={value(profiles.filter(profile => profile.schedule_days?.length || profile.schedule_start_time || profile.schedule_end_time).length)} icon={<Calendar size={16} />} color="neutral" loading={loading} description="Access window configured" />
  </div>;
}
