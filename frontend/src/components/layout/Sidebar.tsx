"use client";

import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { useLayout } from "@/context/LayoutContext";
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
  User,
  Activity
} from "lucide-react";
import { AppLogo } from "./AppLogo";
import { SidebarItem } from "./SidebarItem";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { NAVIGATION_CONFIG } from "@/config/navigation";
import { motion, AnimatePresence } from "framer-motion";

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
  const sidebarWidth = isSidebarCollapsed && !isMobile ? "w-[80px]" : "w-[280px]";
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
          "fixed left-0 top-0 h-screen z-[50] flex flex-col transition-all duration-300 ease-[cubic-bezier(0.25,0.1,0.25,1)]",
          "bg-surface-0/90 backdrop-blur-2xl border-r border-border/70 shadow-[6px_0_30px_rgba(2,6,23,0.3)]",
          sidebarWidth,
          mobileTranslate
        )}
      >
        {/* === HEADER / LOGO === */}
        <div className={cn(
          "h-16 flex items-center shrink-0 transition-all duration-300",
          isSidebarCollapsed && !isMobile ? "justify-center px-0" : "justify-between px-6"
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
        <nav className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar px-2 py-6 space-y-6">
          {NAVIGATION_CONFIG.map((section, sectionIndex) => (
            <div key={sectionIndex} className="animate-fade-in" style={{ animationDelay: `${sectionIndex * 40}ms` }}>

              {/* Section Title */}
              {section.title && (!isSidebarCollapsed || isMobile) && (
                <div className="px-4 mb-2.5 flex items-center gap-2">
                  <h3 className="text-[9px] font-black uppercase tracking-[0.25em] text-slate-500/70 select-none">
                    {section.title}
                  </h3>
                </div>
              )}

              {/* Separator for Collapsed Mode */}
              {section.title && isSidebarCollapsed && !isMobile && (
                <div className="h-px bg-white/5 mx-4 my-4" />
              )}

              {/* Items List */}
              <div className="space-y-1.5">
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
        </nav>

        {/* === FOOTER / PROFILE === */}
        <div className="p-3 border-t border-border/70 bg-surface-1/60">

          {/* Collapse Toggle */}
          {!isMobile && (
            <div className="flex justify-end mb-2 px-1">
              <button
                onClick={toggleSidebar}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-surface-highlight/70 transition-all"
                title={isSidebarCollapsed ? "Expand" : "Collapse"}
              >
                {isSidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
              </button>
            </div>
          )}

          {/* User Status Card */}
          <div className={cn(
            "group relative flex items-center gap-3 rounded-xl transition-all duration-300 border border-transparent mb-1",
            isSidebarCollapsed && !isMobile
              ? "justify-center p-2 bg-transparent"
              : "p-3 bg-white/[0.03] hover:bg-white/[0.08] hover:border-white/5 cursor-pointer"
          )}>

            {/* Avatar with Collapsed Logout Overlay */}
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-xs font-bold text-white shadow-lg shadow-cyan-500/20 ring-2 ring-[#020617]">
                {user?.username?.substring(0, 2).toUpperCase() || <User size={14} />}
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-[2px] border-surface-0 rounded-full animate-pulse" />
              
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
                <p className="text-[13px] font-bold truncate text-slate-200 group-hover:text-white transition-colors">
                  {user?.username || "Admin"}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                  <p className="text-[10px] text-slate-500 truncate capitalize font-mono tracking-wider">
                    {user?.role || "System Operator"}
                  </p>
                </div>
              </div>
            )}

            {/* Expandable Logout Action */}
            {(!isSidebarCollapsed || isMobile) && (
              <button
                type="button"
                onClick={() => {
                   console.log("Logout clicked");
                   logout();
                }}
                className="h-9 w-9 flex items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white transition-all duration-300 border border-rose-500/20 active:scale-95 shadow-lg shadow-rose-500/5 z-30"
                title="Sign Out"
              >
                <LogOut size={18} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
