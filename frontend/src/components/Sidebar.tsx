"use client";

import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { useLayout } from "@/context/LayoutContext";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  FileText,
  Globe,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Network,
  Radio,
  Search,
  Server,
  Settings2,
  Shield,
  ShieldCheck,
  ShieldAlert,
  BellRing,
  Share2,
  Router,
  Scan,
  BookOpen,
  Package,
  Sliders,
  TicketXY,
  Sparkles,
  Workflow,
  Monitor,
  ClipboardList,
  UserCog,
  LayoutDashboard,
  LogOut,
  Network,
  Users,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import Image from "next/image";
import { AppLogo } from "./branding/AppLogo";
import type { NavItem } from "./SidebarItem";
import { SidebarItem } from "./SidebarItem";
import { ThemeSwitcher } from "./ui/ThemeSwitcher";

/**
 * Enterprise Sidebar Navigation
 * Hierarchical menu structure with collapsible groups
 * Design: Minimalist, Professional, Premium
 */
export default function Sidebar() {
  const { logout, user } = useAuth();
  const { isSidebarCollapsed, toggleSidebar, isMobile } = useLayout();
  const { isEnabled } = useFeatures();

  interface MenuSection {
    name: string | null;
    items: NavItem[];
  }

  // =========================================================================
  // ENTERPRISE MENU STRUCTURE - Domain-Based (Max 2 Levels)
  // Organization: Operational → Configuration → Intelligence → System
  // =========================================================================
  const menuSections: MenuSection[] = [
    // ─────────────────────────────────────────────────────────────
    // OPERATIONS (What's happening now)
    // ─────────────────────────────────────────────────────────────
    {
      name: null,
      items: [
        {
          name: "Dashboard",
          icon: LayoutDashboard,
          path: "/dashboard",
          allowedRoles: ["*"],
        },
      ],
    },
    {
      name: "Operations",
      items: [
        {
          name: "Active Sessions",
          icon: Wifi,
          path: "/sessions",
          allowedRoles: ["admin", "engineer", "operator"],
        },
        {
          name: "Traffic Monitor",
          icon: Activity,
          path: "/monitoring",
          allowedRoles: ["admin", "engineer", "operator"],
        },
        {
          name: "Alerts Center",
          icon: BellRing,
          path: "/alerts",
          allowedRoles: ["admin", "engineer", "operator"],
        },
        {
          name: "Topology",
          icon: Share2,
          path: "/topology",
          allowedRoles: ["admin", "engineer"],
          featureFlag: "ui.3d_topology",
        },
        {
          name: "Security Ops",
          icon: ShieldAlert,
          path: "/security",
          allowedRoles: ["admin", "engineer"],
        },
      ],
    },
    // ─────────────────────────────────────────────────────────────
    // AAA (Identity & Access Management)
    // ─────────────────────────────────────────────────────────────
    {
      name: "AAA",
      items: [
        {
          name: "RADIUS Users",
          icon: Users,
          path: "/radius-users",
          allowedRoles: ["admin", "engineer"],
        },
        {
          name: "NAS Devices",
          icon: Router,
          path: "/nas",
          allowedRoles: ["admin", "engineer"],
        },
        {
          name: "Discovery",
          icon: Scan,
          path: "/discovery",
          allowedRoles: ["admin", "engineer"],
        },
      ],
    },
    // ─────────────────────────────────────────────────────────────
    // POLICY (Rules & Control)
    // ─────────────────────────────────────────────────────────────
    {
      name: "Policy",
      items: [
        {
          name: "Policy Engine",
          icon: ShieldCheck,
          path: "/policy",
          allowedRoles: ["admin", "engineer"],
        },
        {
          name: "IPAM",
          icon: BookOpen,
          path: "/ipam",
          allowedRoles: ["admin", "engineer"],
        },
      ],
    },
    // ─────────────────────────────────────────────────────────────
    // BILLING (Commercial)
    // ─────────────────────────────────────────────────────────────
    {
      name: "Billing",
      items: [
        {
          name: "Plans",
          icon: Package,
          path: "/hotspot/plans",
          allowedRoles: ["admin", "finance"],
        },
        {
          name: "Profiles",
          icon: Sliders,
          path: "/hotspot/profiles",
          allowedRoles: ["admin"],
        },
        {
          name: "Vouchers",
          icon: TicketXY,
          path: "/hotspot/vouchers",
          allowedRoles: ["admin", "finance", "operator"],
        },
      ],
    },
    // ─────────────────────────────────────────────────────────────
    // INTELLIGENCE (Analytics & Automation)
    // ─────────────────────────────────────────────────────────────
    {
      name: "Intelligence",
      items: [
        {
          name: "Analytics",
          icon: BarChart3,
          path: "/analytics",
          allowedRoles: ["admin", "engineer", "viewer"],
        },
        {
          name: "AI Insights",
          icon: Sparkles,
          path: "/ai",
          allowedRoles: ["admin", "engineer"],
          featureFlag: "ai.recommendations",
        },
        {
          name: "Automation",
          icon: Workflow,
          path: "/automation",
          allowedRoles: ["admin", "engineer"],
        },
        {
          name: "Ansible Engine",
          icon: Terminal,
          path: "/automation/ansible",
          allowedRoles: ["admin", "engineer"],
        },
      ],
    },
    // ─────────────────────────────────────────────────────────────
    // SYSTEM (Administration)
    // ─────────────────────────────────────────────────────────────
    {
      name: "System",
      items: [
        {
          name: "Zabbix",
          icon: Monitor,
          path: "/zabbix",
          allowedRoles: ["admin", "engineer"],
        },
        {
          name: "Audit Logs",
          icon: ClipboardList,
          path: "/audit",
          allowedRoles: ["admin"],
        },
        {
          name: "Admin Users",
          icon: UserCog,
          path: "/users",
          allowedRoles: ["admin"],
        },
        {
          name: "Settings",
          icon: Settings2,
          path: "/settings",
          allowedRoles: ["*"],
        },
      ],
    },
  ];

  // Helper to check role access
  const hasAccess = (allowedRoles: string[]) => {
    if (allowedRoles.includes("*")) return true;
    const userRole = user?.role || user?.role_name || "admin";
    return allowedRoles.includes(userRole);
  };

  // Helper to check feature access
  const hasFeature = (featureFlag?: string) => {
    if (!featureFlag) return true;
    return isEnabled(featureFlag as Parameters<typeof isEnabled>[0]);
  };



  return (
    <>
      <AnimatePresence>
        {isMobile && !isSidebarCollapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={toggleSidebar}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      <motion.aside
        initial={false}
        animate={{
          width: isMobile ? 280 : isSidebarCollapsed ? 72 : 280,
          x: isMobile && isSidebarCollapsed ? -280 : 0,
        }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
        className="fixed left-0 top-0 h-screen z-[100] flex flex-col backdrop-blur-xl border-r shadow-2xl overflow-hidden bg-surface border-border"
      >
        {/* ═══════════════════════════════════════════════════════════════
            LOGO AREA
        ═══════════════════════════════════════════════════════════════ */}
        <div className={`p-4 flex items-center border-b border-border ${isSidebarCollapsed && !isMobile ? "justify-center" : "justify-between"}`}>
          <div className="flex items-center gap-3 overflow-hidden w-full">
            <AppLogo
              variant={isSidebarCollapsed && !isMobile ? "compact" : "full"}
              size="md"
              animated={true}
              className={isSidebarCollapsed && !isMobile ? "mx-auto" : ""}
            />
          </div>

          {isMobile && (
            <button
              onClick={toggleSidebar}
              className="p-1 rounded-lg hover:bg-surface-highlight text-foreground-muted hover:text-foreground transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            NAVIGATION
        ═══════════════════════════════════════════════════════════════ */}
        <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto overflow-x-hidden custom-scrollbar">
          {menuSections.map((section, sectionIndex) => (
            <div key={sectionIndex} className={section.name ? "mt-4 first:mt-0" : ""}>
              {/* Section Header */}
              {section.name && (!isSidebarCollapsed || isMobile) && (
                <div className="text-[10px] font-bold uppercase tracking-widest mb-2 px-3 flex items-center gap-2 text-foreground-muted opacity-60">
                  <span className="w-1 h-1 rounded-full bg-primary/50" />
                  {section.name}
                </div>
              )}

              {/* Section Divider for Collapsed State */}
              {section.name && isSidebarCollapsed && !isMobile && (
                <div className="h-px bg-border mx-3 my-2" />
              )}

              {/* Menu Items */}
              <div className="space-y-0.5">
                {section.items.filter(item => hasAccess(item.allowedRoles) && hasFeature(item.featureFlag)).map((item) => (
                  <SidebarItem
                    key={item.path}
                    item={item}
                    isSidebarCollapsed={isSidebarCollapsed}
                    isMobile={isMobile}
                    toggleSidebar={toggleSidebar}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* ═══════════════════════════════════════════════════════════════
            BOTTOM SECTION - User Profile & Actions
        ═══════════════════════════════════════════════════════════════ */}
        <div className="p-3 space-y-3 border-t border-border">
          {/* Collapse Toggle */}
          {!isMobile && (
            <button
              onClick={toggleSidebar}
              className="w-full flex items-center justify-center p-2 rounded-lg hover:bg-surface-highlight transition-colors text-foreground-muted"
            >
              {isSidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}


          {/* Theme Switcher */}
          {!isSidebarCollapsed && !isMobile && (
            <div className="px-2">
              <ThemeSwitcher />
            </div>
          )}

          {/* User Profile Card */}
          <div
            className={`rounded-xl p-3 bg-surface-highlight/50 border border-border ${isSidebarCollapsed && !isMobile ? "flex justify-center" : ""}`}
          >
            <div className="flex items-center gap-3">
              {/* Avatar */}
              <div className="relative group cursor-pointer">
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-lg ring-2 ring-primary/20 overflow-hidden bg-primary/10 text-primary"
                >
                  {user?.avatar_url ? (
                    <Image
                      src={user.avatar_url}
                      alt="Profile"
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    user?.username?.substring(0, 2).toUpperCase() || "AD"
                  )}
                </div>
                <div className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-surface bg-success group-hover:scale-110 transition-transform" />
              </div>

              {/* User Info */}
              {!isSidebarCollapsed && (
                <div className="overflow-hidden flex-1 animate-fade-in">
                  <p className="text-sm font-medium truncate text-foreground">
                    {user?.username || "Administrator"}
                  </p>
                  <p className="text-[10px] truncate uppercase tracking-wider text-foreground-muted">
                    {user?.role || "Super Admin"}
                  </p>
                </div>
              )}

              {/* Logout Button */}
              {!isSidebarCollapsed && (
                <button
                  onClick={logout}
                  className="p-1.5 rounded-lg hover:bg-danger/20 transition-colors text-foreground-muted hover:text-danger"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.aside>
    </>
  );
}
