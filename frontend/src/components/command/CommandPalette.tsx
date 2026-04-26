/**
 * Command Palette (Cmd+K) - CNIAP v2
 * 
 * Quick access to widgets, actions, and navigation
 * Keyboard-driven interface for power users
 */

'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Settings,
  Download,
  Upload,
  Share2,
  Trash2,
  RefreshCw,
  Command,
  BarChart3,
  Activity,
  Users,
  Shield,
  Server,
  AlertTriangle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// === COMMAND TYPES ===

export interface CommandAction {
  id: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
  category: 'widget' | 'action' | 'navigation' | 'template';
  keywords?: string[];
  action: () => void;
  shortcut?: string;
}

// === COMMAND PALETTE COMPONENT ===

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: CommandAction[];
  onCommandExecute?: (command: CommandAction) => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  commands,
  onCommandExecute,
}: CommandPaletteProps) {
  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Filter commands based on search
  const filteredCommands = useMemo(() => {
    if (!search) return commands;

    const query = search.toLowerCase();
    return commands.filter((cmd) => {
      const matchLabel = cmd.label.toLowerCase().includes(query);
      const matchDesc = cmd.description?.toLowerCase().includes(query);
      const matchKeywords = cmd.keywords?.some((kw) =>
        kw.toLowerCase().includes(query)
      );
      return matchLabel || matchDesc || matchKeywords;
    });
  }, [commands, search]);

  // Group commands by category
  const groupedCommands = useMemo(() => {
    const groups: Record<string, CommandAction[]> = {};
    filteredCommands.forEach((cmd) => {
      if (!groups[cmd.category]) {
        groups[cmd.category] = [];
      }
      groups[cmd.category].push(cmd);
    });
    return groups;
  }, [filteredCommands]);

  // Focus search input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < filteredCommands.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredCommands.length - 1
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const command = filteredCommands[selectedIndex];
        if (command) {
          command.action();
          onCommandExecute?.(command);
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, filteredCommands, selectedIndex, onCommandExecute]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
        />

        {/* Command Palette */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: -20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-2xl bg-background/95 backdrop-blur-xl border border-[rgba(255,255,255,0.2)] rounded-2xl shadow-2xl overflow-hidden"
        >
          {/* Search Input */}
          <div className="flex items-center gap-3 px-4 py-4 border-b border-[rgba(255,255,255,0.1)]">
            <Search className="w-5 h-5 text-muted-foreground" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder="Search widgets, actions, templates..."
              className="flex-1 bg-transparent text-foreground placeholder:text-muted-foreground outline-none text-lg"
            />
            <kbd className="hidden sm:flex items-center gap-1 px-2 py-1 text-xs font-mono bg-[rgba(255,255,255,0.1)] rounded">
              ESC
            </kbd>
          </div>

          {/* Results */}
          <div className="max-h-[60vh] overflow-y-auto">
            {Object.keys(groupedCommands).length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Search className="w-12 h-12 mb-3 opacity-[0.3]" />
                <p>No results found</p>
                <p className="text-sm mt-1">Try different keywords</p>
              </div>
            ) : (
              <div className="py-2">
                {Object.entries(groupedCommands).map(([category, cmds]) => (
                  <div key={category}>
                    <div className="px-4 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      {category}
                    </div>
                    {cmds.map((cmd) => {
                      const globalIndex = filteredCommands.indexOf(cmd);
                      const isSelected = globalIndex === selectedIndex;
                      const Icon = cmd.icon;

                      return (
                        <button
                          key={cmd.id}
                          onClick={() => {
                            cmd.action();
                            onCommandExecute?.(cmd);
                            onClose();
                          }}
                          className={cn(
                            'w-full flex items-center gap-3 px-4 py-3 transition-colors',
                            isSelected
                              ? 'bg-[rgba(6,182,212,0.2)] border-l-2 border-primary'
                              : 'hover:bg-[rgba(255,255,255,0.05)]'
                          )}
                        >
                          {Icon && (
                            <Icon
                              className={cn(
                                'w-5 h-5',
                                isSelected ? 'text-primary' : 'text-muted-foreground'
                              )}
                            />
                          )}
                          <div className="flex-1 text-left">
                            <div className="font-medium">{cmd.label}</div>
                            {cmd.description && (
                              <div className="text-sm text-muted-foreground">
                                {cmd.description}
                              </div>
                            )}
                          </div>
                          {cmd.shortcut && (
                            <kbd className="hidden sm:block px-2 py-1 text-xs font-mono bg-[rgba(255,255,255,0.1)] rounded">
                              {cmd.shortcut}
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-[rgba(255,255,255,0.1)] text-xs text-muted-foreground">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-[rgba(255,255,255,0.1)] rounded">↑</kbd>
                <kbd className="px-1.5 py-0.5 bg-[rgba(255,255,255,0.1)] rounded">↓</kbd>
                Navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-[rgba(255,255,255,0.1)] rounded">↵</kbd>
                Select
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Command className="w-3 h-3" />
              <span>Command Palette</span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// === HOOK FOR COMMAND PALETTE ===

export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K or Ctrl+K
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    toggle: () => setIsOpen((prev) => !prev),
  };
}

// === WIDGET COMMAND BUILDER ===

export interface WidgetDefinition {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  category: 'kpi' | 'chart' | 'list' | 'specialized';
  keywords?: string[];
}

export const WIDGET_CATALOG: WidgetDefinition[] = [
  {
    id: 'active-sessions',
    name: 'Active Sessions',
    description: 'Real-time user sessions with trends',
    icon: Users,
    category: 'kpi',
    keywords: ['users', 'connections', 'online'],
  },
  {
    id: 'bandwidth-gauge',
    name: 'Bandwidth Usage',
    description: 'Network bandwidth utilization gauge',
    icon: Activity,
    category: 'kpi',
    keywords: ['network', 'traffic', 'speed', 'mbps'],
  },
  {
    id: 'network-traffic',
    name: 'Network Traffic',
    description: 'Traffic chart with customizable views',
    icon: BarChart3,
    category: 'chart',
    keywords: ['bandwidth', 'throughput', 'chart'],
  },
  {
    id: 'grafana-panel',
    name: 'Grafana Panel',
    description: 'Embed a Grafana dashboard panel',
    icon: BarChart3,
    category: 'specialized',
    keywords: ['grafana', 'panel', 'embed', 'dashboard'],
  },
  {
    id: 'system-resources',
    name: 'System Resources',
    description: 'CPU and memory monitoring',
    icon: Server,
    category: 'kpi',
    keywords: ['cpu', 'memory', 'ram', 'performance'],
  },
  {
    id: 'system-health',
    name: 'System Health',
    description: 'Multi-system health overview',
    icon: Shield,
    category: 'specialized',
    keywords: ['status', 'uptime', 'monitoring'],
  },
  {
    id: 'alerts-feed',
    name: 'Alerts Feed',
    description: 'Real-time alert stream',
    icon: AlertTriangle,
    category: 'list',
    keywords: ['notifications', 'warnings', 'critical'],
  },
];

export function buildWidgetCommands(
  onAddWidget: (widgetId: string) => void
): CommandAction[] {
  return WIDGET_CATALOG.map((widget) => ({
    id: `add-widget-${widget.id}`,
    label: `Add ${widget.name}`,
    description: widget.description,
    icon: widget.icon,
    category: 'widget',
    keywords: ['add', 'widget', ...(widget.keywords || [])],
    action: () => onAddWidget(widget.id),
    shortcut: undefined,
  }));
}

// === DASHBOARD ACTION COMMANDS ===

export function buildDashboardCommands(actions: {
  onRefresh?: () => void;
  onSave?: () => void;
  onLoad?: () => void;
  onExport?: () => void;
  onImport?: () => void;
  onShare?: () => void;
  onClear?: () => void;
  onSettings?: () => void;
}): CommandAction[] {
  const commands: CommandAction[] = [];

  if (actions.onRefresh) {
    commands.push({
      id: 'refresh-dashboard',
      label: 'Refresh Dashboard',
      description: 'Reload all widget data',
      icon: RefreshCw,
      category: 'action',
      keywords: ['reload', 'update'],
      action: actions.onRefresh,
      shortcut: 'Cmd+R',
    });
  }

  if (actions.onSave) {
    commands.push({
      id: 'save-dashboard',
      label: 'Save Dashboard',
      description: 'Save current layout and settings',
      icon: Download,
      category: 'action',
      keywords: ['save', 'store'],
      action: actions.onSave,
      shortcut: 'Cmd+S',
    });
  }

  if (actions.onExport) {
    commands.push({
      id: 'export-dashboard',
      label: 'Export Configuration',
      description: 'Download dashboard config as JSON',
      icon: Download,
      category: 'action',
      keywords: ['export', 'download', 'backup'],
      action: actions.onExport,
    });
  }

  if (actions.onImport) {
    commands.push({
      id: 'import-dashboard',
      label: 'Import Configuration',
      description: 'Load dashboard from JSON file',
      icon: Upload,
      category: 'action',
      keywords: ['import', 'upload', 'restore'],
      action: actions.onImport,
    });
  }

  if (actions.onShare) {
    commands.push({
      id: 'share-dashboard',
      label: 'Share Dashboard',
      description: 'Generate shareable link',
      icon: Share2,
      category: 'action',
      keywords: ['share', 'link', 'url'],
      action: actions.onShare,
    });
  }

  if (actions.onClear) {
    commands.push({
      id: 'clear-dashboard',
      label: 'Clear Dashboard',
      description: 'Remove all widgets',
      icon: Trash2,
      category: 'action',
      keywords: ['clear', 'reset', 'remove'],
      action: actions.onClear,
    });
  }

  if (actions.onSettings) {
    commands.push({
      id: 'dashboard-settings',
      label: 'Dashboard Settings',
      description: 'Configure dashboard preferences',
      icon: Settings,
      category: 'action',
      keywords: ['settings', 'preferences', 'config'],
      action: actions.onSettings,
      shortcut: 'Cmd+,',
    });
  }

  return commands;
}
