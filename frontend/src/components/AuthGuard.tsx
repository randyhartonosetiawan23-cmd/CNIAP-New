/* eslint-disable no-console */
'use client';

import { useAuth } from '@/context/AuthContext';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';

export function AuthGuard({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const pathname = usePathname();

    // Public routes that don't need auth
    const publicRoutes = useMemo(() => ['/login', '/register', '/forgot-password', '/auth/login'], []);

    // Compute authorization status synchronously
    const isPublicRoute = publicRoutes.some(route => pathname.startsWith(route));
    const authorized = !loading && (isPublicRoute || !!user);

    useEffect(() => {
        if (loading) return;

        if (!user && !isPublicRoute) {
            // Not logged in and trying to access protected route
            console.log(`AuthGuard: Redirecting to login from ${pathname}`);
            router.replace('/login');
        } else if (user) {
            // [SECURITY] Check for forced password change
            if (user.require_password_change) {
                // Allow access ONLY to password change page and logout
                if (pathname !== '/settings/password' && pathname !== '/auth/logout') {
                    console.log('AuthGuard: Force password change redirect');
                    router.replace('/settings/password?force=true');
                    return;
                }
            }

            // Logged in but trying to access public route (like login page)
            else if (isPublicRoute) {
                console.log('AuthGuard: Redirecting to dashboard');
                router.replace('/dashboard');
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
