"use client";

import "@/app/globals.css";
import { AuthGuard } from "@/components/features/auth/AuthGuard";
import Header from "@/components/layout/Header";
import Sidebar from "@/components/layout/Sidebar";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { cn } from "@/lib/utils";

import { AuthProvider } from "@/context/AuthContext";
import { LayoutProvider, useLayout } from "@/context/LayoutContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { TimeRangeProvider } from "@/context/TimeRangeContext";
import { ToastProvider } from "@/context/ToastContext";
import { TooltipProvider } from "@/components/ui/Tooltip";

import { PerformancePatch } from "@/lib/patches/PerformancePatch";
import { CommandMenu } from "@/components/layout/CommandMenu";
import { IncidentBanner } from "@/components/layout/IncidentBanner";
import { ConfirmationProvider } from "@/context/ConfirmationContext";
import { FeatureProvider } from "@/context/FeatureContext";
import { QueryProvider } from "@/context/QueryProvider";
import { RealtimeProvider } from "@/context/RealtimeContext";
import { Inter } from "next/font/google";
import { usePathname } from "next/navigation";
import React from "react";

const inter = Inter({ subsets: ["latin"] });

// Layout Content Wrapper
function AppContent({ children }: { children: React.ReactNode }) {
    const { isSidebarCollapsed, isMobile: _isMobile, isTheaterMode } = useLayout();
    const pathname = usePathname();
    const isPublicRoute = ["/login", "/register", "/forgot-password", "/auth/login", "/auth/force-password-change"].some(r => pathname.startsWith(r));

    if (isPublicRoute) {
        return <main className={inter.className}>{children}</main>;
    }

    const sidebarOffset = isTheaterMode
        ? "ml-0"
        : (isSidebarCollapsed ? "lg:ml-[80px]" : "lg:ml-[280px]");

    return (
        <div className={`flex min-h-screen bg-background text-foreground ${inter.className} relative overflow-hidden antialiased`}>
            {!isTheaterMode && <Sidebar />}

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
                    isTheaterMode ? "p-0" : "p-4 md:p-6 lg:p-8"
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

export default function ClientRootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <QueryProvider>
            <AuthProvider>
                <FeatureProvider>
                    <ThemeProvider>
                        <LayoutProvider>

                            <TimeRangeProvider>
                                <ToastProvider>
                                    <ConfirmationProvider>
                                        <RealtimeProvider>
                                            <PerformancePatch />
                                            <CommandMenu />
                                            <AuthGuard>
                                                <ErrorBoundary>
                                                    <TooltipProvider>
                                                        <AppContent>{children}</AppContent>
                                                    </TooltipProvider>
                                                </ErrorBoundary>
                                            </AuthGuard>
                                        </RealtimeProvider>
                                    </ConfirmationProvider>
                                </ToastProvider>
                            </TimeRangeProvider>

                        </LayoutProvider>
                    </ThemeProvider>
                </FeatureProvider>
            </AuthProvider>
        </QueryProvider>
    );
}
