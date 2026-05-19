"use client";

import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { useLayout } from "@/context/LayoutContext";
import {
  ChevronLeft,
  ChevronRight,
  Logout,
  Close,
  User
} from "@carbon/icons-react";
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
  const sidebarWidth = isSidebarCollapsed && !isMobile ? "w-[72px]" : "w-[219px]";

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
          "bg-surface-0/95 backdrop-blur-md border-r border-border/20 shadow-panel",
          sidebarWidth,
          isMobile && isSidebarCollapsed ? "-translate-x-full" : "translate-x-0"
        )}
      >
        {/* === HEADER / LOGO === */}
        <div className="h-16 flex items-center shrink-0 border-b border-border/20 relative w-full select-none">
          <div className="absolute left-[18px] top-1/2 -translate-y-1/2">
            <AppLogo
              variant="symbol"
              size={36}
              animate={false}
            />
          </div>
          <span className={cn(
            "absolute left-[66px] top-1/2 -translate-y-1/2 font-black text-[17px] text-foreground tracking-tight whitespace-nowrap",
            isSidebarCollapsed && !isMobile ? "opacity-0 pointer-events-none" : "opacity-100"
          )}>
            CNIAP
          </span>

          {isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <NavIcon icon={Close} size={20} />
            </Button>
          )}
        </div>

        {/* === NAVIGATION SCROLL AREA === */}
        <TooltipProvider delayDuration={100}>
          <nav className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pt-4 pb-2">
            <LayoutGroup id="sidebar-nav">
              {NAVIGATION_CONFIG.map((section, sectionIndex) => (
                <div key={sectionIndex} className="mb-4 last:mb-0">

                  {/* Section Separator & Title Container */}
                  {section.title && (
                    <div className="mx-3 mt-[3px] mb-1 h-2 flex items-center first:mt-0 relative overflow-hidden">
                      <div className={cn(
                        "absolute inset-x-0 h-[1px] bg-border/15 transition-all duration-300 ease-in-out",
                        isSidebarCollapsed && !isMobile ? "opacity-100" : "opacity-0"
                      )} />
                      <h3 className={cn(
                        "pl-1 text-[11px] font-black tracking-[0.05em] text-zinc-500/70 select-none whitespace-nowrap truncate transition-all duration-300 ease-in-out",
                        isSidebarCollapsed && !isMobile ? "opacity-0 max-w-0" : "opacity-100 max-w-[200px]"
                      )}>
                        {section.title}
                      </h3>
                    </div>
                  )}

                  {/* Items List */}
                  <div className="space-y-px">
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
        <div className="pb-4 pt-2 border-t border-border/20 shrink-0 bg-surface-0">

          {/* Collapse Toggle - Mechanical Style */}
          {!isMobile && (
            <div className="flex justify-center mb-3 px-4">
              <button
                onClick={toggleSidebar}
                className="w-full h-8 flex items-center justify-center bg-zinc-950/40 border border-border/20 text-zinc-500 hover:text-primary hover:border-primary/40 transition-all group"
                title={isSidebarCollapsed ? "Expand Registry" : "Collapse Registry"}
              >
                {isSidebarCollapsed ? <NavIcon icon={ChevronRight} size={16} className="group-hover:translate-x-0.5 transition-transform" /> : <NavIcon icon={ChevronLeft} size={16} className="group-hover:-translate-x-0.5 transition-transform" />}
              </button>
            </div>
          )}

          {/* User Status Card */}
          <div className={cn(
            "group relative flex items-center gap-3 transition-all duration-200",
            isSidebarCollapsed && !isMobile
              ? "justify-center px-0 py-2"
              : "px-4 py-2 hover:bg-foreground/[0.02] cursor-pointer"
          )}>

            {/* Avatar with Status */}
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-none bg-surface-2 border border-border/20 flex items-center justify-center text-[11px] font-bold text-foreground">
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
                  <NavIcon icon={Logout} size={16} className="text-white" />
                </button>
              )}
            </div>

            {/* Content info */}
            <div className={cn(
              "flex-1 overflow-hidden min-w-0 transition-all duration-300 ease-in-out whitespace-nowrap",
              isSidebarCollapsed && !isMobile ? "opacity-0 max-w-0 pointer-events-none" : "opacity-100 max-w-[120px]"
            )}>
              <p className="text-[12px] font-bold truncate text-foreground leading-tight">
                {user?.username || "Operator"}
              </p>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5 leading-none font-medium">
                {user?.role || "System Admin"}
              </p>
            </div>

            {/* Logout Action */}
            <button
              type="button"
              onClick={() => { logout(); }}
              className={cn(
                "ml-auto h-8 w-8 flex items-center justify-center border border-transparent hover:border-destructive/20 hover:bg-destructive/5 text-muted-foreground hover:text-destructive z-30 transition-all duration-300 ease-in-out",
                isSidebarCollapsed && !isMobile ? "opacity-0 max-w-0 pointer-events-none overflow-hidden" : "opacity-100 max-w-[32px]"
              )}
              title="Sign Out"
            >
              <NavIcon icon={Logout} size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
