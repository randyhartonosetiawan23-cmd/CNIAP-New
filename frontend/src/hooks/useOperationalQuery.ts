import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';

function useOperationalIdentity() {
  const { user } = useAuth();
  return ['operational-workspace', user?.public_id ?? user?.id ?? 'unavailable', user?.role_slug ?? '', user?.is_superuser ?? false, [...(user?.permissions ?? [])].sort().join(',')];
}

export function useOperationalQuery<T>(key: string[], permission: string, read: (signal: AbortSignal) => Promise<T>, options: { enabled?: boolean; interval?: number | false } = {}) {
  const { hasPermission, loading } = useAuth();
  const identity = useOperationalIdentity();
  return useQuery({ queryKey: [...identity, ...key], queryFn: ({ signal }) => read(signal), enabled: hasPermission(permission) && !loading && options.enabled !== false,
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
