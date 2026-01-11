"use client";

import "@/app/globals.css";
import { AuthGuard } from "@/components/AuthGuard";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import { NotificationCenter } from "@/components/ui/NotificationCenter";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { WidgetSettingsPanel } from "@/components/ui/WidgetSettingsPanel";
import { AuthProvider } from "@/context/AuthContext";
import { LayoutProvider, useLayout } from "@/context/LayoutContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { TimeRangeProvider } from "@/context/TimeRangeContext";
import { ToastProvider } from "@/context/ToastContext";
import { WidgetProvider } from "@/context/WidgetContext";
import { PerformancePatch } from "@/components/PerformancePatch";
import { CommandMenu } from "@/components/CommandMenu";
import { IncidentBanner } from "@/components/IncidentBanner";
import { ScopeHeader } from "@/components/ui/ScopeHeader";
import { ConfirmationProvider } from "@/context/ConfirmationContext";
import { FeatureProvider } from "@/context/FeatureContext";
import { Menu, Wifi } from "lucide-react";
import { Inter } from "next/font/google";
import { usePathname } from "next/navigation";
import React from "react";

const inter = Inter({ subsets: ["latin"] });

function MobileHeader() {
    const { toggleSidebar } = useLayout();

    return (
        <div className="lg:hidden fixed top-0 left-0 right-0 z-30 h-16 bg-background/80 backdrop-blur-md border-b border-white/5 flex items-center justify-between px-4">
            <div className="flex items-center gap-3">
                <button
                    onClick={toggleSidebar}
                    className="p-2 -ml-2 rounded-lg hover:bg-white/5"
                >
                    <Menu className="w-6 h-6" />
                </button>
                <span className="font-bold text-lg tracking-tight">CNIAP</span>
            </div>
            <div className="flex items-center gap-3">
                <NotificationCenter />
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
                    <Wifi className="w-4 h-4 text-white" />
                </div>
            </div>
        </div>
    );
}

function AppContent({ children }: { children: React.ReactNode }) {
    const { isSidebarCollapsed, isMobile } = useLayout();
    const pathname = usePathname();
    const isPublicRoute = ["/login", "/register", "/forgot-password", "/auth/login"].some(r => pathname.startsWith(r));

    if (isPublicRoute) {
        return <main className={inter.className}>{children}</main>;
    }

    return (
        <div className={`flex min-h-screen bg-background text-foreground ${inter.className} relative overflow-hidden`}>
            {/* GLOBAL AMBIENCE - REMOVED for Enterprise Clarity */}
            {/* Solid background handled by class bg-background on parent */}

            <Sidebar />
            <div
                className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out relative z-10 ${isSidebarCollapsed ? "lg:ml-20" : "lg:ml-72"
                    }`}
            >
                <IncidentBanner />
                <MobileHeader />
                {!isMobile && <Header />}

                <main className="flex-1 p-4 md:p-8 pt-20 lg:pt-8 overflow-x-hidden">
                    <div className="max-w-7xl mx-auto w-full animate-fade-in">
                        <ScopeHeader />
                        {children}
                    </div>
                </main>
                <WidgetSettingsPanel />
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
        <AuthProvider>
            <FeatureProvider>
                <ThemeProvider>
                    <LayoutProvider>
                        <WidgetProvider>
                            <TimeRangeProvider>
                                <ToastProvider>
                                    <ConfirmationProvider>
                                        <PerformancePatch />
                                        <CommandMenu />
                                        <AuthGuard>
                                            <ErrorBoundary>
                                                <AppContent>{children}</AppContent>
                                            </ErrorBoundary>
                                        </AuthGuard>
                                    </ConfirmationProvider>
                                </ToastProvider>
                            </TimeRangeProvider>
                        </WidgetProvider>
                    </LayoutProvider>
                </ThemeProvider>
            </FeatureProvider>
        </AuthProvider>
    );
}
