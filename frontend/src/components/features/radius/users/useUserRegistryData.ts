import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, extractCollection } from '@/lib/api-client';
import { getRadiusUsers, getRadiusProfiles, type RadiusProfile, type RadiusUser } from '@/services/radius-api';
import { getGuestProfiles } from '@/services/hotspot-api';
import type { GuestPortalConfig } from './GuestSettingsModal';
import { isGuestAccount, USER_REGISTRY_LIMIT, type RegistryKind } from './user-registry.utils';

export const INITIAL_REGISTRY_LIMIT = 100;
export const REGISTRY_STALE_TIME = 30000;
const SUPPORT_STALE_TIME = 5 * 60 * 1000;

export interface RegistrySnapshot {
  users: RadiusUser[];
  complete: boolean;
  observedAt: number;
}

export function useUserRegistryData({ kind, cadence, paused, editorOpen }: {
  kind: RegistryKind; cadence: number; paused: boolean; editorOpen: boolean;
}) {
  const { user, hasPermission, loading: authLoading } = useAuth();
  const client = useQueryClient();
  const canRead = hasPermission('radius:read') && !authLoading;
  // Never share privileged account/default snapshots across authenticated roles.
  const identity = [user?.public_id ?? user?.id ?? 'unavailable', user?.role_slug ?? '', user?.is_superuser ?? false, [...(user?.permissions ?? [])].sort().join(',')];
  const rootKey = ['radius', 'registry', ...identity];
  const key = [...rootKey, kind];
  const parentSnapshot = kind === 'guests' ? client.getQueryData<RegistrySnapshot>([...rootKey, 'users']) : undefined;
  const registry = useQuery({
    queryKey: key,
    enabled: canRead,
    staleTime: REGISTRY_STALE_TIME,
    gcTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: paused ? false : cadence,
    refetchIntervalInBackground: false,
    initialData: parentSnapshot?.complete ? { ...parentSnapshot, users: parentSnapshot.users.filter(user => isGuestAccount(user.username)) } : undefined,
    initialDataUpdatedAt: parentSnapshot?.observedAt,
    queryFn: async ({ signal }): Promise<RegistrySnapshot> => {
      const params = kind === 'guests' ? { q: 'guest_' } : {};
      const cached = client.getQueryData<RegistrySnapshot>(key);
      const read = async (limit: number) => {
        const result = await getRadiusUsers({ ...params, limit, signal });
        if (!Array.isArray(result)) throw new Error('The registry returned an invalid account snapshot.');
        return result;
      };
      if (!cached) {
        const first = await read(INITIAL_REGISTRY_LIMIT);
        const snapshot = { users: kind === 'guests' ? first.filter(user => isGuestAccount(user.username)) : first, complete: first.length < INITIAL_REGISTRY_LIMIT, observedAt: Date.now() };
        if (snapshot.complete) return snapshot;
        // Publish the first useful page while the full registry loads in the
        // background. No offset pagination against an unordered legacy API.
        client.setQueryData<RegistrySnapshot>(key, snapshot);
      }
      const users = await read(USER_REGISTRY_LIMIT);
      return { users: kind === 'guests' ? users.filter(user => isGuestAccount(user.username)) : users, complete: users.length < USER_REGISTRY_LIMIT, observedAt: Date.now() };
    },
  });
  const guestPolicy = useQuery({
    queryKey: [...rootKey, 'guest-policy-profiles'], queryFn: async () => extractCollection<RadiusProfile>(await getGuestProfiles()),
    enabled: canRead && kind === 'guests', staleTime: SUPPORT_STALE_TIME, retry: false, refetchOnWindowFocus: true, refetchInterval: query => query.state.status === 'error' ? false : SUPPORT_STALE_TIME,
  });
  const portal = useQuery({
    queryKey: [...rootKey, 'guest-portal-config'], queryFn: () => apiFetch<GuestPortalConfig>('/hotspot/portal/config'),
    enabled: canRead && kind === 'guests', staleTime: SUPPORT_STALE_TIME, retry: false, refetchOnWindowFocus: true, refetchInterval: query => query.state.status === 'error' ? false : SUPPORT_STALE_TIME,
  });
  const profiles = useQuery({
    queryKey: [...rootKey, 'profiles'], queryFn: async () => extractCollection<RadiusProfile>(await getRadiusProfiles()),
    enabled: canRead && editorOpen && !(kind === 'guests' && guestPolicy.data), staleTime: SUPPORT_STALE_TIME, retry: false, refetchOnWindowFocus: false,
  });
  const { refetch } = registry;
  const refresh = useCallback(() => refetch({ cancelRefetch: false }), [refetch]);
  const beforeMutation = () => Promise.all(['users', 'guests'].map(scope => client.cancelQueries({ queryKey: [...rootKey, scope], exact: true }, { revert: false })));
  const afterMutation = () => Promise.all(['users', 'guests'].map(scope => client.invalidateQueries({ queryKey: [...rootKey, scope], exact: true })));
  const savePortal = (config: GuestPortalConfig) => client.setQueryData([...rootKey, 'guest-portal-config'], config);
  return { registry, refresh, beforeMutation, afterMutation, portal, profiles, guestPolicy, savePortal };
}
