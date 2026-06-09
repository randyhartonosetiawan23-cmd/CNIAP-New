// [2026-05-25] engineer@sistem.id
// CHANGE  : Aligned app shell spacer transition with the optimized enterprise sidebar width transition.
// REASON  : Prevent perceived layout lag when NOC/Admin users collapse or expand navigation.
// IMPACT  : Authenticated app shell layout transition timing.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

"use client";

import { AuthGuard } from "@/components/features/auth/AuthGuard";
import Header from "@/components/layout/Header";
import Sidebar from "@/components/layout/Sidebar";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { cn } from "@/lib/utils";
import routeGovernance from "@/config/route-governance.json";
import { useLayout } from "@/context/LayoutContext";
import { PerformancePatch } from "@/lib/patches/PerformancePatch";
import { CommandMenu } from "@/components/layout/CommandMenu";
import { IncidentBanner } from "@/components/layout/IncidentBanner";
import { usePathname } from "@/lib/next-compat";
import React, { Suspense } from "react";
import { Minimize } from "lucide-react";
import { GlobalProviders } from "@/providers/GlobalProviders";

// Layout Content Wrapper
function AppContent({ children }: { children: React.ReactNode }) {
    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Integrated a global floating Exit View button visible on all pages in Theater Mode and destructured toggleTheaterMode.
    // REASON  : Prevents users from getting trapped on the NAS Inventory page (or any other page) when in theater/NOC mode.
    // IMPACT  : Global layout shell (ClientRootLayout.tsx)
    // REF     : NOC-THEATER-MODE-EXIT-POLISH
    const { isSidebarCollapsed, isTheaterMode, toggleTheaterMode } = useLayout();
    const pathname = usePathname();
    const isPublicRoute = routeGovernance.publicRoutes.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    ) || routeGovernance.publicPrefixes.some((prefix) => pathname.startsWith(prefix));

    if (isPublicRoute) {
        return <div className="font-sans">{children}</div>;
    }

    return (
        <div className="flex min-h-screen bg-[#0a0b0e] text-foreground font-sans relative overflow-x-hidden">
            {/* Sidebar remains fixed/overlay based on its internal logic */}
            {!isTheaterMode && (
                <Suspense fallback={null}>
                    <Sidebar />
                    {/* [2026-05-01] Spacer for Fixed Sidebar */}
                    <div className={cn(
                        "hidden lg:block shrink-0 transition-all duration-200 ease-out",
                        isSidebarCollapsed ? "w-[68px]" : "w-[200px]"
                    )} />
                </Suspense>
            )}

            <div
                className={cn(
                    "flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out relative z-10 min-w-0",
                    isTheaterMode ? "bg-[#050505]" : ""
                )}
            >
                {/* Global Incident Banner */}
                <IncidentBanner />

                {/* Main Header (Sticky) */}
                {!isTheaterMode && <Header />}

                {/* Page Content */}
                <main className={cn(
                    "flex-1 transition-all duration-500 w-full min-w-0 overflow-x-hidden",
                    isTheaterMode ? "p-0" : "p-2 md:p-4 lg:p-5"
                )}>
                    <div className={cn(
                        "w-full animate-fade-in mx-auto",
                        isTheaterMode ? "max-w-full" : "max-w-[1600px]"
                    )}>
                        {children}
                    </div>
                </main>

                {/* Global Workspace Footer removed per request */}
            </div>
            {/* Global floating Exit View button (Theater Mode Only) */}
            {isTheaterMode && (
                <div className="fixed top-4 right-4 z-[100] animate-in fade-in slide-in-from-top-4 duration-700">
                    <button
                        onClick={() => toggleTheaterMode()}
                        className="h-10 pl-2 pr-4 bg-zinc-950/95 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 transition-all duration-500 gap-3 group flex items-center shadow-lg"
                    >
                        <div className="flex items-center justify-center w-6 h-6 bg-zinc-900 group-hover:bg-zinc-800 transition-colors border border-zinc-800">
                             <Minimize className="w-3 h-3 text-zinc-400 group-hover:text-zinc-200 transition-colors" />
                        </div>
                        <span className="text-[10px] font-bold tracking-widest uppercase">EXIT VIEW</span>
                    </button>
                </div>
            )}
        </div>
    );
}

export default function ClientRootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <GlobalProviders>
            <PerformancePatch />
            <CommandMenu />
            <AuthGuard>
                <ErrorBoundary>
                    <AppContent>{children}</AppContent>
                </ErrorBoundary>
            </AuthGuard>
        </GlobalProviders>
    );
}
