"use client";

import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { useLayout } from "@/context/LayoutContext";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
  User
} from "lucide-react";
import { AppLogo } from "./AppLogo";
import { SidebarItem } from "./SidebarItem";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { NAVIGATION_CONFIG } from "@/config/navigation";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { TooltipProvider } from "@/components/ui/Tooltip";

export default function Sidebar() {
  const { logout, user } = useAuth();
  const { isSidebarCollapsed, toggleSidebar, isMobile } = useLayout();
  const { isEnabled } = useFeatures();

  const hasAccess = (allowedRoles: string[]) => {
    if (allowedRoles.includes("*")) return true;
    const userRole = user?.role || user?.role_name || "admin";
    return allowedRoles.includes(userRole);
  };

  const hasFeature = (featureFlag?: string) => {
    if (!featureFlag) return true;
    return isEnabled(featureFlag as Parameters<typeof isEnabled>[0]);
  };

  // Dynamic widths
  const sidebarWidth = isSidebarCollapsed && !isMobile ? "w-[72px]" : "w-[240px]";
  const mobileTranslate = isMobile && isSidebarCollapsed ? "-translate-x-full" : "translate-x-0";

  return (
    <>
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {isMobile && !isSidebarCollapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggleSidebar}
            className="fixed inset-0 z-40 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar Container */}
      <aside
        className={cn(
          "fixed top-0 left-0 h-screen z-[50] flex flex-col transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)] overflow-hidden",
          "bg-[#111318] border-r border-[#1f2230]",
          sidebarWidth,
          isMobile && isSidebarCollapsed ? "-translate-x-full" : "translate-x-0"
        )}
      >
        {/* === HEADER / LOGO === */}
        <div className={cn(
          "mt-3 mb-3 h-12 flex items-center shrink-0 transition-all duration-300",
          isSidebarCollapsed && !isMobile ? "justify-center px-0" : "justify-between px-3"
        )}>
          <div className="flex items-center gap-3 overflow-hidden">
            <AppLogo
              variant={isSidebarCollapsed && !isMobile ? "symbol" : "lockup"}
              size="md"
              animate={true}
            />
          </div>

          {isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="w-5 h-5" />
            </Button>
          )}
        </div>

        {/* === NAVIGATION SCROLL AREA === */}
        {/* [2026-05-01] FINAL POLISH: py-2 and space-y-4 for optimal enterprise vertical rhythm. */}
        <TooltipProvider delayDuration={0}>
          <nav className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar px-3 py-3 space-y-3">
            <LayoutGroup id="sidebar-nav">
              {NAVIGATION_CONFIG.map((section, sectionIndex) => (
                <div key={sectionIndex}>

                  {/* Section Title */}
                  {/* [2026-05-01] CHANGE: Reduced tracking + font-semibold (not black). Splunk uses restrained small caps, not heavy labels */}
                  {section.title && (!isSidebarCollapsed || isMobile) && (
                    <div className="px-1 mb-1 flex items-center gap-2">
                      <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-600 select-none">
                        {section.title}
                      </h3>
                    </div>
                  )}

                  {/* Separator for Collapsed Mode */}
                  {section.title && isSidebarCollapsed && !isMobile && (
                    <div className="h-px bg-[#1f2230] mx-3 my-3" />
                  )}

                  {/* Items List */}
                  <div className="space-y-0">
                    {section.items.filter(item => hasAccess(item.allowedRoles) && hasFeature(item.featureFlag)).map((item) => (
                      <SidebarItem
                        key={item.path}
                        item={item}
                        collapsed={isSidebarCollapsed && !isMobile}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </LayoutGroup>
          </nav>
        </TooltipProvider>

        {/* === FOOTER / PROFILE === */}
        <div className="px-3 pb-4 pt-3 border-t border-[#1f2230] shrink-0 bg-[#111318]">

          {/* Collapse Toggle */}
          {!isMobile && (
            <div className="flex justify-end mb-3 px-0">
              <button
                onClick={toggleSidebar}
                className="p-1.5 rounded text-zinc-600 hover:text-zinc-400 transition-colors"
                title={isSidebarCollapsed ? "Expand" : "Collapse"}
              >
                {isSidebarCollapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
              </button>
            </div>
          )}

          {/* User Status Card */}
          {/* [2026-05-01] CHANGE: Removed card background entirely. Flat layout, no box — matches Grafana/Splunk user footer pattern */}
          <div className={cn(
            "group relative flex items-center gap-3 transition-all duration-200",
            isSidebarCollapsed && !isMobile
              ? "justify-center"
              : "px-1 py-1 rounded-lg hover:bg-white/[0.04] cursor-pointer"
          )}>

            {/* Avatar with Status */}
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-[10px] font-bold text-zinc-100 ring-2 ring-[#111318]">
                {user?.username?.substring(0, 2).toUpperCase() || <User size={13} />}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-emerald-500 border-[1.5px] border-[#111318] rounded-full" />

              {/* Collapsed Logout Trigger */}
              {isSidebarCollapsed && !isMobile && (
                <button
                  onClick={logout}
                  className="absolute inset-0 z-20 flex items-center justify-center bg-rose-600 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-300 scale-75 group-hover:scale-100"
                  title="Sign Out"
                >
                  <LogOut size={14} className="text-white" />
                </button>
              )}
            </div>

            {/* Content info */}
            {(!isSidebarCollapsed || isMobile) && (
              <div className="flex-1 overflow-hidden min-w-0">
                <p className="text-[12.5px] font-semibold truncate text-zinc-200 leading-tight">
                  {user?.username || "Admin"}
                </p>
                <p className="text-[10.5px] text-zinc-500 truncate mt-0.5 leading-tight">
                  {user?.role || "System Operator"}
                </p>
              </div>
            )}

            {/* Logout Action */}
            {(!isSidebarCollapsed || isMobile) && (
              <button
                type="button"
                onClick={() => { logout(); }}
                className="ml-auto h-7 w-7 flex items-center justify-center rounded text-zinc-600 hover:text-rose-400 transition-colors z-30"
                title="Sign Out"
              >
                <LogOut size={15} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
