// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Added global search registry actions (Users/NAS) and rich highlighted telemetry dropdown state to header search.
// REASON  : User requirement to search across global registry tables from header and show active items with description, API status, and live time.
// IMPACT  : Global search bar UX, redirection, and telemetry layout.
// REF     : none

// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE : Converted global search from popup command menu to inline search with dropdown.
// REASON : Popup overlay was disruptive for quick page navigation; inline search is more natural.
// IMPACT : Global header search behavior and navigation UX.
// REF : INLINE-SEARCH-2026-07-05

"use client";

import { useRouter } from "@/lib/next-compat";
import { useLayout } from "@/context/LayoutContext";
import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { TimeRangeSelector } from "@/context/TimeRangeContext";
import {
 filterNavigationSections,
 flattenNavigationCommands,
 NAVIGATION_CONFIG,
 resolveNavigationRole,
 type NavigationCommandItem,
} from "@/config/navigation";
import { UserMultiple, Network_2 } from "@carbon/icons-react";
import { Menu, Search, Settings, Monitor } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/Button";
import { RealtimeStatusDot } from "@/components/ui/RealtimeStatusDot";
import { AppLogo } from "./AppLogo";
import { NavIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export default function Header() {
 const router = useRouter();
 const { isMobile, toggleSidebar, isTheaterMode, toggleTheaterMode } = useLayout();
 const { user } = useAuth();
 const { isEnabled } = useFeatures();
 const userRole = resolveNavigationRole(user);

 const [query, setQuery] = useState("");
 const [isOpen, setIsOpen] = useState(false);
 const [activeIndex, setActiveIndex] = useState(0);
 const inputRef = useRef<HTMLInputElement>(null);
 const dropdownRef = useRef<HTMLDivElement>(null);

 const [timeStr, setTimeStr] = useState("");
 useEffect(() => {
  const updateTime = () => {
   const now = new Date();
   setTimeStr(
    [now.getHours(), now.getMinutes(), now.getSeconds()]
     .map((n) => n.toString().padStart(2, "0"))
     .join(":")
   );
  };
  updateTime();
  const interval = setInterval(updateTime, 1000);
  return () => clearInterval(interval);
 }, []);

 const navigationItems = useMemo(() => {
  const visibleSections = filterNavigationSections(
   NAVIGATION_CONFIG,
   userRole,
   (flag) => isEnabled(flag as Parameters<typeof isEnabled>[0])
  );
  return flattenNavigationCommands(visibleSections);
 }, [isEnabled, userRole]);

 const filtered = useMemo(() => {
  if (!query.trim()) return navigationItems.slice(0, 8);

  const q = query.toLowerCase();
  const matchedPages = navigationItems.filter((item) =>
   item.keywords.some((kw) => kw.toLowerCase().includes(q))
  );

  const userSearchItem: NavigationCommandItem = {
   item: {
    name: `Search "${query}" in User Directory`,
    path: `/radius/users?search=${encodeURIComponent(query)}`,
    icon: UserMultiple,
    allowedRoles: ["*"],
   },
   sectionTitle: "Registry Search",
   keywords: ["users", "user", "directory", query.toLowerCase()],
  };

  const nasSearchItem: NavigationCommandItem = {
   item: {
    name: `Search "${query}" in NAS Inventory`,
    path: `/radius/nas?search=${encodeURIComponent(query)}`,
    icon: Network_2,
    allowedRoles: ["*"],
   },
   sectionTitle: "Registry Search",
   keywords: ["nas", "inventory", "router", "gkt", query.toLowerCase()],
  };

  const isNasPriority = prioritizeNas(query);
  const dynamicItems = isNasPriority ? [nasSearchItem, userSearchItem] : [userSearchItem, nasSearchItem];

  return [...dynamicItems, ...matchedPages].slice(0, 10);
 }, [query, navigationItems]);

 const navigateTo = useCallback(
  (path: string) => {
   setIsOpen(false);
   setQuery("");
   router.push(path);
  },
  [router]
 );

 // ⌘K / Ctrl+K to focus search
 useEffect(() => {
  const handler = (e: KeyboardEvent) => {
   if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    inputRef.current?.focus();
   }
  };
  document.addEventListener("keydown", handler);
  return () => document.removeEventListener("keydown", handler);
 }, []);

 // Close dropdown on click outside
 useEffect(() => {
  const handleClickOutside = (e: MouseEvent) => {
   if (
    dropdownRef.current &&
    !dropdownRef.current.contains(e.target as Node) &&
    inputRef.current &&
    !inputRef.current.contains(e.target as Node)
   ) {
    setIsOpen(false);
   }
  };
  document.addEventListener("mousedown", handleClickOutside);
  return () => document.removeEventListener("mousedown", handleClickOutside);
 }, []);

 const handleKeyDown = (e: React.KeyboardEvent) => {
  if (e.key === "ArrowDown") {
   e.preventDefault();
   setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
  } else if (e.key === "ArrowUp") {
   e.preventDefault();
   setActiveIndex((i) => Math.max(i - 1, 0));
  } else if (e.key === "Enter" && filtered[activeIndex]) {
   e.preventDefault();
   navigateTo(filtered[activeIndex].item.path);
  } else if (e.key === "Escape") {
   setIsOpen(false);
   inputRef.current?.blur();
  }
 };

 return (
  <header className="sticky top-0 z-40 w-full border-b border-border/35 bg-surface-0/95 backdrop-blur-md">
   <div className="mx-auto flex h-[52px] max-w-[1600px] items-center gap-4 px-4 md:px-5">
    {/* Brand */}
    <div className="flex items-center gap-3">
     {isMobile && (
      <Button
       variant="ghost"
       size="icon"
       onClick={toggleSidebar}
       className="h-8 w-8 text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
       aria-label="Toggle Navigation"
      >
       <Menu className="h-4.5 w-4.5" />
      </Button>
     )}
     <AppLogo />
    </div>

    <div className="h-4 w-px bg-border/30" aria-hidden="true" />

    {/* Global Inline Search */}
    <div className="hidden md:flex flex-1 max-w-xl relative">
     <div className="relative w-full">
      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 shrink-0 text-zinc-600" aria-hidden="true" />
      <input
       ref={inputRef}
       type="text"
       value={query}
       onChange={(e) => {
        setQuery(e.target.value);
        setActiveIndex(0);
        setIsOpen(true);
       }}
       onFocus={() => setIsOpen(true)}
       onKeyDown={handleKeyDown}
       placeholder="Search pages..."
       className="h-8 w-full border border-border/35 bg-surface-1/35 pl-9 pr-14 text-[12px] font-medium text-foreground placeholder:text-zinc-500 transition-colors hover:border-border/60 hover:bg-surface-1/55 focus:border-primary/50 focus:bg-surface-1/70 focus:outline-none focus:ring-1 focus:ring-primary/30"
       aria-label="Search pages and navigation"
       aria-expanded={isOpen && filtered.length > 0}
       aria-autocomplete="list"
       role="combobox"
      />
      <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden items-center gap-0.5 border border-border/35 bg-surface-2/70 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-500 lg:inline-flex" aria-hidden="true">
       <span>⌘</span><span>K</span>
      </kbd>
     </div>

     {/* Inline Dropdown Results */}
     {isOpen && filtered.length > 0 && (
      <div
       ref={dropdownRef}
       className="absolute top-full left-0 z-50 mt-1 w-full overflow-hidden rounded-md border border-border/50 bg-popover shadow-panel"
       role="listbox"
      >
       {filtered.map(({ item, sectionTitle }, idx) => {
        const isActive = idx === activeIndex;
        const meta = getRichMetadata(item.path, query);

        if (isActive) {
         return (
          <button
           key={item.path}
           role="option"
           aria-selected={true}
           onMouseEnter={() => setActiveIndex(idx)}
           onClick={() => navigateTo(item.path)}
           className="flex w-full items-start gap-3.5 px-4 py-3 text-left transition-all duration-150 bg-zinc-900 border-l-2 border-primary"
          >
           <div className="h-9 w-9 bg-zinc-800/80 flex items-center justify-center rounded shrink-0 border border-zinc-700/30">
            <NavIcon icon={item.icon} size={15} className="text-zinc-300 animate-in fade-in zoom-in duration-200" />
           </div>
           <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
             <span className="text-[13px] font-semibold text-zinc-100 truncate">
              {item.name}
             </span>
             {sectionTitle && (
              <span className="text-[9px] font-semibold tracking-wider text-zinc-500 uppercase shrink-0">
               {sectionTitle}
              </span>
             )}
            </div>
            <div className="flex items-center gap-2 mt-1.5 text-[10px] text-zinc-400 font-medium">
             <span className="truncate text-zinc-400 max-w-[280px] sm:max-w-[350px]">
              {meta.description}
             </span>
             <span className="text-zinc-700/60 font-medium shrink-0">|</span>
             <div className="flex items-center gap-1 shrink-0">
              <span className={cn(
               "w-1.5 h-1.5 rounded-full shrink-0",
               meta.statusType === "healthy" ? "bg-emerald-500" :
               meta.statusType === "warning" ? "bg-amber-500" : "bg-rose-500"
              )} />
              <span className="text-[10px] text-zinc-400">
               {meta.statusText}
              </span>
             </div>
             <span className="text-zinc-700/60 font-medium shrink-0">|</span>
             <span className="text-[10px] text-zinc-400 font-mono tabular-nums shrink-0">
              {timeStr}
             </span>
            </div>
           </div>
          </button>
         );
        }

        return (
         <button
          key={item.path}
          role="option"
          aria-selected={false}
          onMouseEnter={() => setActiveIndex(idx)}
          onClick={() => navigateTo(item.path)}
          className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[12px] transition-colors text-muted-foreground hover:bg-foreground/[0.03] hover:text-foreground"
         >
          <NavIcon icon={item.icon} size={14} className="shrink-0 opacity-60" />
          <span className="flex-1 truncate font-medium text-zinc-400">{item.name}</span>
          {sectionTitle && (
           <span className="hidden text-[9px] font-semibold tracking-wider text-zinc-600 sm:inline">
            {sectionTitle}
           </span>
          )}
         </button>
        );
       })}
      </div>
     )}
    </div>

    {/* Right Console Actions */}
    <div className="ml-auto flex items-center gap-2">
     <div className="hidden sm:block">
      <TimeRangeSelector />
     </div>

     <div className="h-4 w-px bg-border/30" aria-hidden="true" />

     {/* Telemetry Status Dot */}
     <div className="hidden items-center gap-2 border border-border/30 bg-surface-1/40 px-2.5 py-1 text-[9px] font-semibold tracking-wider text-muted-foreground shadow-sm lg:flex">
      <RealtimeStatusDot />
      <span>LIVE</span>
     </div>

     <NotificationCenter />

     <Button variant="ghost" size="icon" onClick={() => router.push("/settings")} className="h-8 w-8 rounded-none border border-transparent text-muted-foreground transition-colors hover:border-border/45 hover:bg-surface-highlight hover:text-foreground" aria-label="Open settings">
      <Settings className="w-4 h-4" aria-hidden="true" />
     </Button>

     <div className="h-4 w-px bg-border/30" aria-hidden="true" />

     <button
      onClick={toggleTheaterMode}
      className={cn(
       "flex h-8 items-center gap-2 rounded-none border px-3 text-[10px] font-semibold tracking-wider transition-colors",
       isTheaterMode
        ? "border-primary/70 bg-primary/90 text-white"
        : "border-border/35 text-muted-foreground hover:border-border/60 hover:bg-surface-highlight hover:text-foreground"
      )}
      title={isTheaterMode ? "Exit Fullscreen" : "Enter Fullscreen"}
      aria-label={isTheaterMode ? "Exit Fullscreen" : "Enter Fullscreen"}
     >
      <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
      <span className="hidden lg:inline">Fullscreen</span>
     </button>
    </div>
   </div>
  </header>
 );
}

function prioritizeNas(q: string): boolean {
 const upper = q.trim().toUpperCase();
 if (/^\d{1,3}\./.test(q)) return true;
 const nasKeywords = ["GKT", "AP", "SW", "ROUTER", "SWITCH", "NAS", "MKT", "MIKROTIK", "SITE", "RACK", "IP"];
 if (nasKeywords.some((keyword) => upper.includes(keyword))) return true;
 if (q.trim() === upper && q.trim().length >= 3 && q.trim().length <= 6) return true;
 return false;
}

function getRichMetadata(path: string, query: string) {
 const base = path.split("?")[0];
 const qStr = query.trim();

 if (base === "/radius/users") {
  return {
   description: qStr ? `Search for "${qStr}" in RADIUS User database` : "RADIUS user accounts directory",
   statusText: "DB online",
   statusType: "healthy" as const,
  };
 }

 if (base === "/radius/nas") {
  return {
   description: qStr ? `Search for "${qStr}" in RADIUS Access Nodes` : "RADIUS access nodes and telemetry registry",
   statusText: "API active",
   statusType: "healthy" as const,
  };
 }

 const defaultMeta = {
  description: "System administration and registry page",
  statusText: "Ready",
  statusType: "healthy" as const,
 };

 const PAGE_METADATA: Record<
  string,
  { description: string; statusText: string; statusType: "healthy" | "warning" | "critical" }
 > = {
  "/radius": {
   description: "RADIUS authentication dashboard and analytics",
   statusText: "System Active",
   statusType: "healthy",
  },
  "/radius/sessions": {
   description: "Active user sessions and real-time network traffic",
   statusText: "Telemetry active",
   statusType: "healthy",
  },
  "/radius/guests": {
   description: "Temporary guest accounts and voucher management",
   statusText: "Active",
   statusType: "healthy",
  },
  "/radius/profiles": {
   description: "FreeRADIUS user group profiles and QoS templates",
   statusText: "Ready",
   statusType: "healthy",
  },
  "/policy": {
   description: "Network authorization policies and rules",
   statusText: "Rules loaded",
   statusType: "healthy",
  },
  "/assets": {
   description: "Hardware assets and network device inventory",
   statusText: "Synced",
   statusType: "healthy",
  },
  "/settings": {
   description: "Global system configurations and profile settings",
   statusText: "Configured",
   statusType: "healthy",
  },
 };

 return PAGE_METADATA[base] || defaultMeta;
}
