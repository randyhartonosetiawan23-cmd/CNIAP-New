'use client';

import { TrendWidget } from '@/components/ui/TrendWidget';
import { UserAccess, UserMultiple, Checkmark, Locked, DataBase } from '@/lib/icons/carbon';
import { formatBytes } from '@/lib/formatters';
import { recordedTotal } from '../sessions/session-utils';
import type { RadiusUser } from '@/services/radius-api';

export function UserObservabilityGrid({ users, loading, available }: { users: RadiusUser[]; loading: boolean; available: boolean }) {
  const enabled = users.filter(user => user.is_active).length;
  const sessions = recordedTotal(users, 'active_sessions');
  const usage = recordedTotal(users, 'total_usage_30d');
  const metric = (value: number | null) => available && value != null ? value.toLocaleString() : '—';
  return <div className="grid grid-cols-2 gap-2 bg-surface-0 p-3 md:grid-cols-3 md:p-4 lg:grid-cols-5">
    <TrendWidget title="Loaded accounts" value={metric(users.length)} icon={<UserAccess size={16} />} loading={loading} color="neutral" description="Registry snapshot" />
    <TrendWidget title="Enabled accounts" value={metric(enabled)} icon={<Checkmark size={16} />} loading={loading} color="success" description="Authorized for access" />
    <TrendWidget title="Concurrent sessions" value={metric(sessions)} icon={<UserMultiple size={16} />} loading={loading} color="info" description="API counts · loaded accounts" />
    <TrendWidget title="Data usage (30d)" value={available && usage != null ? formatBytes(usage) : '—'} icon={<DataBase size={16} />} loading={loading} color="neutral" description="Recorded · loaded accounts" />
    <TrendWidget title="Disabled accounts" value={metric(users.length - enabled)} icon={<Locked size={16} />} loading={loading} color={enabled < users.length ? 'warning' : 'neutral'} description="Authorization disabled" />
  </div>;
}
