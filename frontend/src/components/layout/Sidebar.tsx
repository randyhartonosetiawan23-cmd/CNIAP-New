// [2026-05-25] engineer@sistem.id
// CHANGE  : Refactored sidebar shell to filter navigation once, share route state with items, and use restrained enterprise surfaces.
// REASON  : Improve NOC/Admin route switching speed, reduce repeated item work, and avoid decorative global sidebar effects.
// IMPACT  : Sidebar rendering, RBAC/feature navigation visibility, mobile drawer behavior, collapsed rail behavior.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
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
import { filterNavigationSections, NAVIGATION_CONFIG } from "@/config/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { TooltipProvider } from "@/components/ui/Tooltip";

export default function Sidebar() {
  const { logout, user } = useAuth();
  const { isSidebarCollapsed, toggleSidebar, isMobile } = useLayout();
  const { isEnabled } = useFeatures();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const collapsed = isSidebarCollapsed && !isMobile;
  const userRole = user?.role || user?.role_name || "admin";

  const visibleSections = useMemo(
    () => filterNavigationSections(
      NAVIGATION_CONFIG,
      userRole,
      (featureFlag) => isEnabled(featureFlag as Parameters<typeof isEnabled>[0])
    ),
    [isEnabled, userRole]
  );

  const sidebarWidth = collapsed ? "w-[72px]" : "w-[219px]";

  return (
    <>
      <AnimatePresence>
        {isMobile && !isSidebarCollapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggleSidebar}
            className="fixed inset-0 z-40 bg-[rgba(0,0,0,0.58)] lg:hidden"
          />
        )}
      </AnimatePresence>

      <aside
        className={cn(
          "fixed top-0 left-0 h-screen z-[50] flex flex-col transition-[width,transform] duration-200 ease-out overflow-hidden",
          "bg-surface-0 border-r border-border/30 shadow-panel-soft",
          sidebarWidth,
          isMobile && isSidebarCollapsed ? "-translate-x-full" : "translate-x-0"
        )}
      >
        <div className="h-16 flex items-center shrink-0 border-b border-border/30 relative w-full select-none">
          <div className="absolute left-[18px] top-1/2 -translate-y-1/2">
            <AppLogo
              variant="symbol"
              size={36}
              animate={false}
            />
          </div>
          <span className={cn(
            "absolute left-[66px] top-1/2 -translate-y-1/2 font-black text-[17px] text-foreground tracking-tight whitespace-nowrap transition-opacity duration-150",
            collapsed ? "opacity-0 pointer-events-none" : "opacity-100"
          )}>
            CNIAP
          </span>

          {isMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/70"
              aria-label="Close navigation"
            >
              <NavIcon icon={Close} size={20} />
            </Button>
          )}
        </div>

        <TooltipProvider delayDuration={100}>
          <nav
            aria-label="Primary navigation"
            className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pt-3 pb-2"
          >
            {visibleSections.map((section) => (
              <div key={section.title ?? "root"} className="mb-3 last:mb-0">
                {section.title && (
                  <div className="mx-3 mt-1 mb-1.5 h-5 flex items-center relative overflow-hidden">
                    <div className={cn(
                      "absolute inset-x-0 h-px bg-border/30 transition-opacity duration-150",
                      collapsed ? "opacity-100" : "opacity-0"
                    )} />
                    <h3 className={cn(
                      "pl-1 text-[10px] font-bold tracking-[0.08em] text-zinc-500/80 select-none whitespace-nowrap truncate uppercase transition-[opacity,max-width] duration-150",
                      collapsed ? "opacity-0 max-w-0" : "opacity-100 max-w-[190px]"
                    )}>
                      {section.title}
                    </h3>
                  </div>
                )}

                <div className="space-y-px">
                  {section.items.map((item) => (
                    <SidebarItem
                      key={item.path}
                      item={item}
                      collapsed={collapsed}
                      pathname={pathname}
                      searchParams={searchParams}
                      isMobile={isMobile}
                      onMobileNavigate={toggleSidebar}
                    />
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </TooltipProvider>

        <div className="pb-4 pt-2 border-t border-border/30 shrink-0 bg-surface-0">
          {!isMobile && (
            <div className="flex justify-center mb-3 px-4">
              <button
                type="button"
                onClick={toggleSidebar}
                className="w-full h-9 flex items-center justify-center bg-surface-1 border border-border/40 text-zinc-500 hover:text-primary hover:border-primary/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
                title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isSidebarCollapsed ? <NavIcon icon={ChevronRight} size={16} /> : <NavIcon icon={ChevronLeft} size={16} />}
              </button>
            </div>
          )}

          <div className={cn(
            "group relative flex items-center gap-3 transition-colors duration-150",
            collapsed
              ? "justify-center px-0 py-2"
              : "px-4 py-2 hover:bg-foreground/[0.02]"
          )}>
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-none bg-surface-2 border border-border/30 flex items-center justify-center text-[11px] font-bold text-foreground">
                {user?.username?.substring(0, 2).toUpperCase() || <NavIcon icon={User} size={14} />}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-success border-2 border-surface-0 rounded-none" />

              {collapsed && (
                <button
                  type="button"
                  onClick={logout}
                  className="absolute inset-0 z-20 flex items-center justify-center bg-destructive rounded-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <NavIcon icon={Logout} size={16} className="text-white" />
                </button>
              )}
            </div>

            <div className={cn(
              "flex-1 overflow-hidden min-w-0 transition-[opacity,max-width] duration-150 ease-out whitespace-nowrap",
              collapsed ? "opacity-0 max-w-0 pointer-events-none" : "opacity-100 max-w-[120px]"
            )}>
              <p className="text-[12px] font-bold truncate text-foreground leading-tight">
                {user?.username || "Operator"}
              </p>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5 leading-none font-medium">
                {user?.role || "System Admin"}
              </p>
            </div>

            <button
              type="button"
              onClick={logout}
              className={cn(
                "ml-auto h-9 w-9 flex items-center justify-center border border-transparent hover:border-destructive/25 hover:bg-destructive/5 text-muted-foreground hover:text-destructive z-30 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70",
                collapsed ? "opacity-0 max-w-0 pointer-events-none overflow-hidden" : "opacity-100 max-w-[36px]"
              )}
              title="Sign out"
              aria-label="Sign out"
            >
              <NavIcon icon={Logout} size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
