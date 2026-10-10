import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useCallback, useMemo } from 'react';

function useOperationalIdentity() {
  const { user } = useAuth();
  const principal = user?.public_id ?? user?.id ?? 'unavailable', role = user?.role_slug ?? '', superuser = user?.is_superuser ?? false, permissions = [...(user?.permissions ?? [])].sort().join(',');
  return useMemo(() => ['operational-workspace', principal, role, superuser, permissions], [principal, role, superuser, permissions]);
}

export function useOperationalQuery<T>(key: string[], permission: string, read: (signal: AbortSignal) => Promise<T>, options: { enabled?: boolean; interval?: number | false } = {}) {
  const { hasPermission, loading } = useAuth();
  const identity = useOperationalIdentity();
  return useQuery({ queryKey: [...identity, ...key], queryFn: ({ signal }) => {
    // Manual refetch also passes this gate; `enabled` only controls scheduling.
    if (loading || !hasPermission(permission)) throw new Error(`Read permission is required: ${permission}`);
    return read(signal);
  }, enabled: hasPermission(permission) && !loading && options.enabled !== false,
    staleTime: 30000, gcTime: 5 * 60 * 1000, retry: false, refetchOnWindowFocus: false, refetchInterval: options.interval ?? false, refetchIntervalInBackground: false });
}

export function useOperationalAction(permission: string, resources: string[]) {
  const client = useQueryClient(), identity = useOperationalIdentity();
  const { hasPermission } = useAuth();
  return useMutation({ mutationFn: async (execute: () => Promise<unknown>) => {
    if (!hasPermission(permission)) throw new Error('Write permission is required.');
    await Promise.all(resources.map(resource => client.cancelQueries({ queryKey: [...identity, resource] })));
    return execute();
  }, onSuccess: async () => { await Promise.all(resources.map(resource => client.invalidateQueries({ queryKey: [...identity, resource] }))); } });
}

export function useOperationalRefresh(resource: string, permission: string) {
  const client = useQueryClient(), identity = useOperationalIdentity();
  const { hasPermission, loading } = useAuth();
  return useCallback(async () => {
    if (loading || !hasPermission(permission)) return;
    await client.invalidateQueries({ queryKey: [...identity, resource] });
  }, [client, identity, hasPermission, loading, permission, resource]);
}
