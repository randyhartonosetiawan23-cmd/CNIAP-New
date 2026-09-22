// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import { Check, Palette } from '@/lib/icons';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { Theme } from '@/context/ThemeContext';
import { THEMES, useTheme } from '@/context/ThemeContext';


export function ThemeSwitcher() {
 const { theme: currentTheme, setTheme } = useTheme();
 const [isOpen, setIsOpen] = useState(false);

 const handleThemeChange = (newTheme: Theme) => {
 setTheme(newTheme);
 setIsOpen(false);
 };

 const currentThemeData = THEMES.find(t => t.id === currentTheme) || THEMES[0];

 return (
 <div className="relative">
 {/* Theme Button */}
 <button
 onClick={() => setIsOpen(!isOpen)}
 className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface/50 hover:bg-surface-highlight border border-border transition-colors "
 aria-label="Switch theme"
 >
 <Palette className="h-4 w-4 text-primary" />
 <span className="text-sm font-medium hidden sm:inline">{currentThemeData.name}</span>
 </button>

 {/* Theme Selector Dropdown */}
 {isOpen && (
 <>
 {/* Backdrop */}
 <div
 className="fixed inset-0 z-40"
 onClick={() => setIsOpen(false)}
 />

 {/* Dropdown */}
 <Card className="absolute right-0 top-full mt-2 w-80 sm:w-96 z-50 p-4 animate-scale-in">
 <div className="space-y-3">
 <div className="flex items-center gap-2 mb-4">
 <Palette className="h-5 w-5 text-primary" />
 <h3 className="font-semibold text-white">Select Theme</h3>
 </div>

 {THEMES.map((theme) => {
 const isActive = theme.id === currentTheme;

 return (
 <button
 key={theme.id}
 onClick={() => handleThemeChange(theme.id)}
 className={`w-full p-3 rounded-lg border-2 transition-colors text-left ${isActive
 ? 'border-primary bg-[rgba(6,182,212,0.1)]'
 : 'border-border hover:border-[rgba(6,182,212,0.5)] bg-surface/30'
 }`}
 >
 <div className="flex items-center justify-between mb-2">
 <div className="flex items-center gap-2">
 <span className="font-medium text-white">{theme.name}</span>
 {isActive && (
 <Check className="h-4 w-4 text-primary" />
 )}
 {theme.id === 'midnight' && (
 <Badge variant="info" className="text-xs">Default</Badge>
 )}
 </div>
 </div>

 <p className="text-xs text-foreground-muted mb-3">
 {theme.description}
 </p>

 {/* Color Preview */}
 <div className="flex gap-2">
 <div
 className="w-12 h-6 rounded border border-[rgba(255,255,255,0.2)]"
 style={{ backgroundColor: theme.colors.bg }}
 title="Background"
 />
 <div
 className="w-12 h-6 rounded border border-[rgba(255,255,255,0.2)]"
 style={{ backgroundColor: theme.colors.accent }}
 title="Accent"
 />
 </div>
 </button>
 );
 })}
 </div>

 <div className="mt-4 pt-3 border-t border-border">
 <p className="text-xs text-foreground-muted">
 Theme preference is saved to your browser
 </p>
 </div>
 </Card>
 </>
 )}
 </div>
 );
}
