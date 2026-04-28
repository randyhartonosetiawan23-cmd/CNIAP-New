"use client";

import "@/app/globals.css";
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
    const { isSidebarCollapsed, isMobile: _isMobile, isTheaterMode } = useLayout();
    const pathname = usePathname();
    const isPublicRoute = routeGovernance.publicRoutes.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    ) || routeGovernance.publicPrefixes.some((prefix) => pathname.startsWith(prefix));

    if (isPublicRoute) {
        return <main className="font-sans">{children}</main>;
    }

    const sidebarOffset = isTheaterMode
        ? "ml-0"
        : (isSidebarCollapsed ? "lg:ml-[80px]" : "lg:ml-[280px]");

    return (
        <div className="flex min-h-screen bg-background text-foreground font-sans relative overflow-hidden">
            {!isTheaterMode && (
                <Suspense fallback={null}>
                    <Sidebar />
                </Suspense>
            )}

            <div
                className={cn(
                    "flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out relative z-10",
                    sidebarOffset
                )}
            >
                {/* Global Incident Banner (Top of stack) */}
                <IncidentBanner />

                {/* Main Header (Sticky) - Hidden in Theater Mode for max space */}
                {!isTheaterMode && <Header />}

                {/* Page Content */}
                <main className={cn(
                    "flex-1 overflow-y-auto overflow-x-hidden transition-all duration-500",
                    isTheaterMode ? "p-0" : "p-3 md:p-5 lg:p-6"
                )}>
                    <div className={cn(
                        "w-full animate-fade-in mx-auto",
                        isTheaterMode ? "max-w-full" : "max-w-screen-2xl"
                    )}>
                        {children}
                    </div>
                </main>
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
