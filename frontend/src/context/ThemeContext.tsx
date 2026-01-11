"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// 10 Premium Theme Variants
export type Theme =
  // Dark Modes
  | "midnight" | "ocean" | "sunset" | "forest" | "nebula"
  // Light Modes
  | "slate" | "dawn" | "mint" | "lilac" | "polar";

export const THEMES: {
  id: Theme;
  name: string;
  type: "dark" | "light";
  icon: string;
  description: string;
  colors: { bg: string; accent: string };
}[] = [
    // Dark
    { id: "midnight", name: "Midnight", type: "dark", icon: "🌙", description: "Deep void & indigo", colors: { bg: "#05050A", accent: "#6366F1" } },
    { id: "ocean", name: "Ocean", type: "dark", icon: "🌊", description: "Abyssal blue & cyan", colors: { bg: "#0B1120", accent: "#06B6D4" } },
    { id: "sunset", name: "Sunset", type: "dark", icon: "🌅", description: "Dark obsidian & amber", colors: { bg: "#191414", accent: "#F59E0B" } },
    { id: "forest", name: "Forest", type: "dark", icon: "🌲", description: "Deep jungle & emerald", colors: { bg: "#051510", accent: "#10B981" } },
    { id: "nebula", name: "Nebula", type: "dark", icon: "🌌", description: "Galactic plum & magenta", colors: { bg: "#100515", accent: "#D946EF" } },
    // Light
    { id: "slate", name: "Slate", type: "light", icon: "☀️", description: "Bright grey & indigo", colors: { bg: "#F8FAFC", accent: "#4F46E5" } },
    { id: "dawn", name: "Dawn", type: "light", icon: "🌅", description: "Warm paper & orange", colors: { bg: "#FFF7ED", accent: "#EA580C" } },
    { id: "mint", name: "Mint", type: "light", icon: "🌿", description: "Crisp white & teal", colors: { bg: "#F0FDF4", accent: "#0D9488" } },
    { id: "lilac", name: "Lilac", type: "light", icon: "🌸", description: "Soft lavender & violet", colors: { bg: "#FAF5FF", accent: "#7C3AED" } },
    { id: "polar", name: "Polar", type: "light", icon: "❄️", description: "Ice white & sky blue", colors: { bg: "#F0F9FF", accent: "#0284C7" } },
  ];

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  cycleTheme: () => void;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Helper to get initial theme (runs once during initialization)
function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "midnight";
  const saved = localStorage.getItem("campus-nms-theme") as Theme;
  if (saved && THEMES.some((t) => t.id === saved)) {
    return saved;
  }
  // Default to system preference? For now default to midnight
  return "midnight";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Use lazy initialization to avoid setState in effect
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);

  // Use ref to track if we're on client side
  const isBrowser = typeof window !== "undefined";
  const [mounted, setMounted] = useState(isBrowser);

  // If not mounted yet, trigger mount on client
  useEffect(() => {
    if (!mounted) {
      setMounted(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply theme to DOM (external system sync)
  useEffect(() => {
    if (!mounted) return;

    // Remove all theme classes
    THEMES.forEach((t) => document.documentElement.classList.remove(t.id));
    // Add current theme class
    document.documentElement.classList.add(theme);

    // Set dark/light mode for Tailwind
    const themeObj = THEMES.find(t => t.id === theme);
    if (themeObj?.type === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
    } else {
      document.documentElement.classList.remove("light");
      document.documentElement.classList.add("dark");
    }
    localStorage.setItem("campus-nms-theme", theme);
  }, [theme, mounted]);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((current) => {
      const currentIndex = THEMES.findIndex((t) => t.id === current);
      const nextIndex = (currentIndex + 1) % THEMES.length;
      return THEMES[nextIndex].id;
    });
  }, []);

  const themeObj = THEMES.find(t => t.id === theme);
  const isDark = themeObj?.type === "dark" || themeObj === undefined;

  const value = useMemo(
    () => ({ theme, setTheme, cycleTheme, isDark }),
    [theme, setTheme, cycleTheme, isDark]
  );

  if (!mounted) {
    return <>{children}</>;
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
