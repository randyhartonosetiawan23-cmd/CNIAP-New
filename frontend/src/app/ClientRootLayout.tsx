// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the rendered application shell and theater exit control with the flat enterprise baseline.
// REASON  : The active root layout still used hardcoded backgrounds and a heavy exit-control shadow.
// IMPACT  : Shell presentation and keyboard focus only; route guards, theater mode, and layout behavior remain unchanged.
// REF     : UI-GLOBAL-SHELL-CONSISTENCY-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [2026-05-25] engineer@sistem.id
// CHANGE : Aligned app shell spacer transition with the optimized enterprise sidebar width transition.
// REASON : Prevent perceived layout lag when NOC/Admin users collapse or expand navigation.
// IMPACT : Authenticated app shell layout transition timing.
// REF : SIDEBAR-ENTERPRISE-NOC-2026-05-25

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
import { Minimize } from "@/lib/icons";
import { GlobalProviders } from "@/providers/GlobalProviders";

// Layout Content Wrapper
function AppContent({ children }: { children: React.ReactNode }) {
 // [2026-05-17] engineer@sistem.id
 // CHANGE : Integrated a global floating Exit View button visible on all pages in Theater Mode and destructured toggleTheaterMode.
 // REASON : Prevents users from getting trapped on the NAS Inventory page (or any other page) when in theater/NOC mode.
 // IMPACT : Global layout shell (ClientRootLayout.tsx)
 // REF : NOC-THEATER-MODE-EXIT-POLISH
 const { isSidebarCollapsed, isTheaterMode, toggleTheaterMode } = useLayout();
 const pathname = usePathname();
 const isPublicRoute = routeGovernance.publicRoutes.some(
 (route) => pathname === route || pathname.startsWith(`${route}/`)
 ) || routeGovernance.publicPrefixes.some((prefix) => pathname.startsWith(prefix));

 if (isPublicRoute) {
 return <div className="font-sans">{children}</div>;
 }

 return (
  <div className="relative flex min-h-screen overflow-x-hidden bg-surface-0 font-sans text-foreground">
 {/* Sidebar remains fixed/overlay based on its internal logic */}
 {!isTheaterMode && (
 <Suspense fallback={null}>
 <Sidebar />
 {/* [2026-05-01] Spacer for Fixed Sidebar */}
 <div className={cn(
  "hidden lg:block shrink-0 transition-[width] duration-200 ease-out",
 isSidebarCollapsed ? "w-[68px]" : "w-[200px]"
 )} />
 </Suspense>
 )}

 <div
 className={cn(
 "flex-1 flex flex-col min-h-screen transition-colors duration-300 ease-in-out relative z-10 min-w-0",
  isTheaterMode ? "bg-background" : ""
 )}
 >
 {/* Global Incident Banner */}
 <IncidentBanner />

 {/* Main Header (Sticky) */}
 {!isTheaterMode && <Header />}

 {/* Page Content */}
 <main className={cn(
  "flex-1 transition-[padding] duration-500 w-full min-w-0 overflow-x-hidden",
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
  type="button"
  onClick={() => toggleTheaterMode()}
  className="group flex h-10 items-center gap-3 border border-border bg-surface-1 pl-2 pr-4 text-muted-foreground transition-colors duration-150 hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
  >
  <div className="flex h-6 w-6 items-center justify-center border border-border bg-surface-2 transition-colors group-hover:bg-surface-highlight">
  <Minimize className="h-3 w-3 text-muted-foreground transition-colors group-hover:text-foreground" />
 </div>
 <span className="text-[10px] font-bold tracking-widest">Exit View</span>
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
