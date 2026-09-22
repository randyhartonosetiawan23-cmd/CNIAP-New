// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route the loading indicator through the application icon registry.
// REASON  : Keep the frontend icon dependency boundary centralized without changing authentication behavior.
// IMPACT  : Auth loading icon import only; route governance and redirect behavior remain unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17
'use client';

import { useAuth } from '@/context/AuthContext';
import routeGovernance from '@/config/route-governance.json';
import { Loader2 } from '@/lib/icons';
import { usePathname, useRouter } from '@/lib/next-compat';
import { useEffect, useMemo } from 'react';
import { isSafeInternalPath } from '@/utils/secure-utils';

// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Validate authenticated redirect parameters before navigation.
// REASON      : A redirect containing /infra/ previously bypassed same-origin validation.
// RISK        : External or executable redirect values could navigate the authenticated browser.
// MITIGATION  : Fail closed unless the redirect is a single-slash same-origin application path.
// TESTING     : Auth redirect security regression contract and frontend validation suite.
// APPROVAL    : Pending repository review.
// REF         : AUTH-REDIRECT-SECURITY-2026-09-18
// ============================================================

export function AuthGuard({ children }: { children: React.ReactNode }) {
 const { user, loading } = useAuth();
 const router = useRouter();
 const pathname = usePathname();

 // Public routes that don't need auth
 const publicRoutes = useMemo(() => routeGovernance.publicRoutes, []);
 const publicPrefixes = useMemo(() => routeGovernance.publicPrefixes, []);

 // Compute authorization status synchronously
 const isPublicRoute = publicRoutes.some(route => pathname === route || pathname.startsWith(`${route}/`))
 || publicPrefixes.some(prefix => pathname.startsWith(prefix));
 const authorized = !loading && (isPublicRoute || !!user);

 useEffect(() => {
 if (loading) return;

 if (!user && !isPublicRoute) {
 // Not logged in and trying to access protected route
 router.replace('/login');
 } else if (user) {
 // [SECURITY] Check for forced password change
 if (user.require_password_change) {
 // Allow access ONLY to force password change page and logout
 if (pathname !== '/auth/force-password-change' && pathname !== '/auth/logout') {
 router.replace('/auth/force-password-change');
 return;
 }
 }

 // Logged in but trying to access public route (like login page)
 else if (isPublicRoute) {
 const searchParams = new URLSearchParams(window.location.search);
 const redirectParam = searchParams.get('redirect');

 if (redirectParam) {
 if (!isSafeInternalPath(redirectParam)) {
 router.replace('/radius');
 return;
 }

 // [UX] Handle Infrastructure Tools (External)
 // If the path starts with /infra/ or /cniap/infra/, force a browser reload
 // because these are handled by Traefik, not Next.js router.
 if (redirectParam.startsWith('/infra/') || redirectParam.includes('/infra/')) {
 window.location.assign(redirectParam);
 return;
 }

 // Handle Internal Routes (strip basepath if needed)
 // If the redirect path starts with /cniap, strip it for internal routing
 const cleanPath = redirectParam.startsWith("/cniap")
 ? redirectParam.substring(6)
 : (redirectParam.startsWith("/") ? redirectParam : `/${redirectParam}`);

 router.replace(cleanPath || '/radius');
 } else {
 router.replace('/radius');
 }
 }
 }
 }, [user, loading, router, pathname, isPublicRoute]);

 if (loading || !authorized) {
 return (
 <div className="min-h-screen flex items-center justify-center bg-[#05050A]">
 <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
 </div>
 );
 }

 return <>{children}</>;
}
