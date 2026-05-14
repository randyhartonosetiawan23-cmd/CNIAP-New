"use client";

import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { useLayout } from "@/context/LayoutContext";
import {
  CaretLeft,
  CaretRight,
  SignOut,
  X,
  User
} from "@phosphor-icons/react";
import { AppLogo } from "./AppLogo";
import { SidebarItem } from "./SidebarItem";
import { Button } from "@/components/ui/Button";
import { NavIcon } from "@/components/ui/icons";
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
          "fixed top-0 left-0 h-screen z-[50] flex flex-col transition-[width] duration-300 ease-in-out overflow-hidden",
          "bg-surface-0/95 backdrop-blur-md border-r border-white/[0.05] shadow-[8px_0_32px_rgba(0,0,0,0.5)]",
          sidebarWidth,
          isMobile && isSidebarCollapsed ? "-translate-x-full" : "translate-x-0"
        )}
      >
        {/* === HEADER / LOGO === */}
        <div className={cn(
          "h-14 flex items-center shrink-0 transition-all duration-300 border-b border-border/40 px-6",
          isSidebarCollapsed && !isMobile ? "justify-start" : "justify-between"
        )}>
          <div className="flex items-center gap-3 overflow-hidden">
            <AppLogo
              variant={isSidebarCollapsed && !isMobile ? "symbol" : "lockup"}
              size="sm"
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
              <NavIcon icon={X} size={20} />
            </Button>
          )}
        </div>

        {/* === NAVIGATION SCROLL AREA === */}
        <TooltipProvider delayDuration={0}>
          <nav className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pt-6 pb-2 space-y-1">
            <LayoutGroup id="sidebar-nav">
              {NAVIGATION_CONFIG.map((section, sectionIndex) => (
                <div key={sectionIndex} className="mb-4 last:mb-0">

                  {/* Section Title */}
                  {section.title && (!isSidebarCollapsed || isMobile) && (
                    <div className="px-6 h-10 flex items-center">
                      <h3 className="text-[11px] font-bold tracking-wider text-zinc-500 select-none uppercase">
                        {section.title}
                      </h3>
                    </div>
                  )}

                  {/* Separator for Collapsed Mode */}
                  {section.title && isSidebarCollapsed && !isMobile && (
                    <div className="h-10 flex items-center px-6">
                      <div className="h-[1px] w-full bg-border/10" />
                    </div>
                  )}

                  {/* Items List */}
                  <div className="space-y-0.5">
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
        <div className="pb-4 pt-2 border-t border-border/10 shrink-0 bg-surface-0">

          {/* Collapse Toggle - Mechanical Style */}
          {!isMobile && (
            <div className="flex justify-center mb-4 px-3">
              <button
                onClick={toggleSidebar}
                className="w-full h-8 flex items-center justify-center bg-zinc-950 border border-border/10 text-zinc-500 hover:text-primary hover:border-primary/40 transition-all group"
                title={isSidebarCollapsed ? "Expand Registry" : "Collapse Registry"}
              >
                {isSidebarCollapsed ? <NavIcon icon={CaretRight} size={14} className="group-hover:scale-110" /> : <NavIcon icon={CaretLeft} size={14} className="group-hover:scale-110" />}
              </button>
            </div>
          )}

          {/* User Status Card */}
          <div className={cn(
            "group relative flex items-center gap-3 transition-all duration-200",
            isSidebarCollapsed && !isMobile
              ? "justify-center"
              : "px-4 py-2 hover:bg-white/[0.01] cursor-pointer"
          )}>

            {/* Avatar with Status */}
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-none bg-zinc-900 border border-border/10 flex items-center justify-center text-[11px] font-bold text-zinc-100">
                {user?.username?.substring(0, 2).toUpperCase() || <NavIcon icon={User} size={14} />}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-success border-2 border-surface-0 rounded-none shadow-[0_0_8px_rgba(0,230,118,0.3)]" />

              {/* Collapsed Logout Trigger */}
              {isSidebarCollapsed && !isMobile && (
                <button
                  onClick={logout}
                  className="absolute inset-0 z-20 flex items-center justify-center bg-destructive rounded-none opacity-0 group-hover:opacity-100 transition-all duration-300 scale-90 group-hover:scale-100"
                  title="Sign Out"
                >
                  <NavIcon icon={SignOut} size={16} className="text-white" />
                </button>
              )}
            </div>

            {/* Content info */}
            {(!isSidebarCollapsed || isMobile) && (
              <div className="flex-1 overflow-hidden min-w-0">
                <p className="text-[12px] font-bold truncate text-zinc-200 leading-tight">
                  {user?.username || "Operator"}
                </p>
                <p className="text-[10px] text-zinc-500 truncate mt-0.5 leading-none font-medium">
                  {user?.role || "System Admin"}
                </p>
              </div>
            )}

            {/* Logout Action */}
            {(!isSidebarCollapsed || isMobile) && (
              <button
                type="button"
                onClick={() => { logout(); }}
                className="ml-auto h-8 w-8 flex items-center justify-center border border-transparent hover:border-destructive/20 hover:bg-destructive/5 text-muted-foreground hover:text-destructive transition-all z-30"
                title="Sign Out"
              >
                <NavIcon icon={SignOut} size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
