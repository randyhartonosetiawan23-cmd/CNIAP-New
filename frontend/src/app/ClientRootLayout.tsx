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
// [CLEANUP] Font is already handled in RootLayout
import { usePathname } from "next/navigation";
import React, { Suspense } from "react";

// Layout Content Wrapper
function AppContent({ children }: { children: React.ReactNode }) {
    const { isSidebarCollapsed, isTheaterMode } = useLayout();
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
                        "hidden lg:block shrink-0 transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)]",
                        isSidebarCollapsed ? "w-[72px]" : "w-[240px]"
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
        </div>
    );
}

import { GlobalProviders } from "@/providers/GlobalProviders";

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
