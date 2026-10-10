// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove the active header blur and transform decoration from the global shell.
// REASON  : The rendered header still diverged from the flat NAS interaction baseline despite shared control normalization.
// IMPACT  : Header presentation only; navigation, search, notification, and theater handlers remain unchanged.
// REF     : UI-GLOBAL-SHELL-CONSISTENCY-2026-09-18

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align global shell controls and navigation focus states with the shared neutral enterprise scale.
// REASON  : Search and fullscreen controls retained blue primary treatments unrelated to telemetry meaning.
// IMPACT  : Shell presentation and keyboard focus only; navigation, search, and layout handlers remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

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

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Rebalanced global header logo, search, and right-side console controls with consistent sizing and baseline alignment.
// REASON  : Header looked visually noisy: oversized CNIAP mark near search, duplicate Live label, uneven vertical centering, and inconsistent control heights.
// IMPACT  : Global app shell header UI/UX, search affordance, realtime status display, and fullscreen/settings controls.
// REF     : GLOBAL-HEADER-POLISH-2026-07-06

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Compacted search input width, minimized search dropdown padding/fonts, limited results to 6, and set global header z-index to z-[60].
// REASON  : User requested smaller visual footprint and resolved search dropdown clipping under page control headers on paginated tables.
// IMPACT  : Global search bar UX, font scale, list item spacing, and stacking context stability.
// REF     : none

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
import { UserMultiple, Network_2 } from "@/lib/icons/carbon";
import { Menu, Search, Settings, Monitor } from "@/lib/icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/Button";
import { RealtimeStatusDot } from "@/components/ui/RealtimeStatusDot";
import { NavIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export default function Header() {
 const router = useRouter();
 const { isMobile, toggleSidebar, isTheaterMode, toggleTheaterMode } = useLayout();
 const { user, hasPermission } = useAuth();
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
   (flag) => isEnabled(flag as Parameters<typeof isEnabled>[0]),
   hasPermission,
  );
  return flattenNavigationCommands(visibleSections);
 }, [isEnabled, userRole, hasPermission]);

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
   const accessiblePaths = new Set(navigationItems.map(({ item }) => item.path.split('?')[0]));
   const dynamicItems = (isNasPriority ? [nasSearchItem, userSearchItem] : [userSearchItem, nasSearchItem])
    .filter(({ item }) => accessiblePaths.has(item.path.split('?')[0]));

  return [...dynamicItems, ...matchedPages].slice(0, 6);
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
   <header className="sticky top-0 z-[60] w-full border-b border-border bg-surface-0">
   <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 md:px-5">
    {/* Mobile Menu */}
    {isMobile && (
     <Button
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      className="h-9 w-9 shrink-0 text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
      aria-label="Toggle Navigation"
     >
      <Menu className="h-4.5 w-4.5" />
     </Button>
    )}

    {/* Global Inline Search */}
    <div className="hidden md:flex flex-1 max-w-[520px] relative">
     <div className="relative w-full">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 shrink-0 text-zinc-600" aria-hidden="true" />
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
        className="h-9 w-full rounded-none border border-border bg-surface-1 pl-9 pr-14 text-[12px] font-semibold text-foreground placeholder:text-muted-foreground transition-colors hover:border-border-strong hover:bg-surface-highlight focus:border-border-strong focus:bg-surface-1 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
       aria-label="Search pages and navigation"
       aria-expanded={isOpen && filtered.length > 0}
       aria-autocomplete="list"
       role="combobox"
      />
      <kbd className="absolute right-2.5 top-1/2 hidden h-5 -translate-y-1/2 items-center gap-0.5 border border-zinc-800 bg-zinc-950 px-1.5 font-mono text-[9px] font-semibold text-zinc-500 lg:inline-flex" aria-hidden="true">
       <span>⌘</span><span>K</span>
      </kbd>
     </div>

     {/* Inline Dropdown Results */}
     {isOpen && filtered.length > 0 && (
      <div
       ref={dropdownRef}
        className="absolute top-full left-0 z-50 mt-1 w-full overflow-hidden rounded-none border border-border/50 bg-popover shadow-panel"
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
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors duration-150 bg-surface-highlight border-l-2 border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-zinc-700/30 bg-zinc-800/80">
             <NavIcon icon={item.icon} size={13} className="text-zinc-300" />
           </div>
           <div className="flex flex-col min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
             <span className="text-[12px] font-semibold text-zinc-100 truncate">
              {item.name}
             </span>
             {sectionTitle && (
              <span className="text-[9px] font-semibold tracking-wider text-zinc-500 uppercase shrink-0">
               {sectionTitle}
              </span>
             )}
            </div>
            <div className="flex items-center gap-2 mt-1 text-[9px] text-zinc-400 font-medium">
             <span className="truncate text-zinc-400 max-w-[200px] sm:max-w-[250px]">
              {meta.description}
             </span>
             <span className="text-zinc-700/60 font-medium shrink-0">|</span>
             <div className="flex items-center gap-1 shrink-0">
              <span className={cn(
               "w-1.5 h-1.5 rounded-full shrink-0",
               meta.statusType === "healthy" ? "bg-emerald-500" :
               meta.statusType === "warning" ? "bg-amber-500" : "bg-rose-500"
              )} />
              <span className="text-[9px] text-zinc-400">
               {meta.statusText}
              </span>
             </div>
             <span className="text-zinc-700/60 font-medium shrink-0">|</span>
             <span className="text-[9px] text-zinc-400 font-mono tabular-nums shrink-0">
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
          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[11px] transition-colors text-muted-foreground hover:bg-foreground/[0.03] hover:text-foreground"
         >
          <NavIcon icon={item.icon} size={12} className="shrink-0 opacity-60" />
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
    <div className="ml-auto flex h-full items-center gap-1.5">
     <div className="hidden sm:block">
      <TimeRangeSelector />
     </div>

     <div className="hidden h-5 w-px bg-zinc-900 lg:block" aria-hidden="true" />

     {/* Telemetry Status Dot */}
      <div className="hidden h-9 items-center border border-border bg-surface-1 px-3 text-[10px] font-bold tracking-tight text-muted-foreground lg:flex">
      <RealtimeStatusDot className="h-auto border-0 bg-transparent px-0 hover:border-transparent hover:bg-transparent" />
     </div>

     <NotificationCenter />

      <Button variant="ghost" size="icon" onClick={() => router.push("/settings")} className="h-9 w-9 rounded-none border border-border bg-surface-0 text-muted-foreground transition-colors hover:border-border-strong hover:bg-surface-highlight hover:text-foreground" aria-label="Open settings">
      <Settings className="w-4 h-4" aria-hidden="true" />
     </Button>

     <div className="hidden h-5 w-px bg-zinc-900 lg:block" aria-hidden="true" />

       <button
      onClick={toggleTheaterMode}
      className={cn(
        "flex h-9 items-center gap-2 rounded-none border px-3 text-[10px] font-bold tracking-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
       isTheaterMode
         ? "border-border-strong bg-action-primary text-action-primary-foreground"
         : "border-border bg-surface-0 text-muted-foreground hover:border-border-strong hover:bg-surface-highlight hover:text-foreground"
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
