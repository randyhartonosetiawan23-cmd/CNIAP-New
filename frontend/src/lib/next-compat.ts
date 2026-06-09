import { lazy, type ComponentType } from "react";
import { useNavigate, useLocation, useSearchParams as useRouterSearchParams } from "react-router";
export { useParams } from "react-router";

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

export function useSearchParams(): URLSearchParams {
  const [searchParams] = useRouterSearchParams();
  return searchParams;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dynamic<T extends ComponentType<any>>(importFn: () => Promise<{ default: T }>) {
  return lazy(importFn);
}
