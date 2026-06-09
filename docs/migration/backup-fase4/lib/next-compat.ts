import { lazy } from  react;
import { useNavigate, useLocation } from react-router;
export { useParams, useSearchParams } from react-router;

export function useRouter() {
  const navigate = useNavigate();
  return {
    push: (to: string) => navigate(to),
    replace: (to: string) => navigate(to, { replace: true }),
    back: () => navigate(-1),
    forward: () => navigate(1),
    refresh: () => {},
    prefetch: () => {},
  };
}

export function usePathname() {
  return useLocation().pathname;
}

export function dynamic<T>(importFn: () => Promise<{ default: T }>) {
  return lazy(importFn as any);
}
