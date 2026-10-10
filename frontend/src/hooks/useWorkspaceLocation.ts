import { usePathname, useRouter, useSearchParams } from '@/lib/next-compat';

export function useWorkspaceLocation() {
  const params = useSearchParams(), pathname = usePathname(), router = useRouter();
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value == null || value === '') next.delete(key); else next.set(key, value);
    }
    const query = next.toString(); router.replace(`${pathname}${query ? `?${query}` : ''}`);
  };
  return { params, update };
}
