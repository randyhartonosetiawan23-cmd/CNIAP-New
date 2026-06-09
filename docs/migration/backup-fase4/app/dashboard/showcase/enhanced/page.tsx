/**
 * Enhanced Dashboard Showcase - CNIAP v2
 * 
 * Comprehensive demonstration of all enhanced widgets, features, and capabilities
 * Includes: Command Palette, Templates, Persistence, Performance, Mobile Support
 */

"use client";

import React, { useState, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Download,
  Share2,
  RefreshCw,
  Plus,
  Layout,
  Zap,
  Smartphone,
  Command as CommandIcon,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";

// Enhanced Components
import { CommandPalette, buildWidgetCommands, buildDashboardCommands, useCommandPalette } from "@/components/command/CommandPalette";
import { ActiveSessionsWidget } from "@/components/widgets/kpi/ActiveSessionsWidget";
import { BandwidthGaugeWidget } from "@/components/widgets/charts/BandwidthGaugeWidget";
import { NetworkTrafficWidget } from "@/components/widgets/charts/NetworkTrafficWidget";
import { SystemResourcesWidget } from "@/components/widgets/kpi/SystemResourcesWidget";

// Dashboard utilities
import {
  getAllTemplates,
  getTemplate,
  type DashboardTemplate,
  type WidgetConfig,
} from "@/lib/dashboard-templates";
import {
  saveCurrentDashboard,
  exportDashboard,
  importDashboard,
  copyShareableUrl,
  enableAutoSave,
} from "@/lib/dashboard-persistence";

// Hooks
import { useResponsive } from "@/hooks/useResponsive";
import { MobileDashboardLayout } from "@/components/layouts/MobileDashboardLayout";

// === WIDGET REGISTRY ===
const WIDGET_COMPONENTS = {
  "active-sessions": ActiveSessionsWidget,
  "bandwidth-gauge": BandwidthGaugeWidget,
  "network-traffic": NetworkTrafficWidget,
  "system-resources": SystemResourcesWidget,
};

// === MAIN COMPONENT ===
export default function EnhancedDashboardShowcase() {
  const { isMobile } = useResponsive();
  const { isOpen: isCommandOpen, open: openCommand, close: closeCommand } = useCommandPalette();

  // Dashboard state
  const [widgets, setWidgets] = useState<WidgetConfig[]>([
    {
      id: "sessions-1",
      type: "active-sessions",
      position: { x: 0, y: 0 },
      size: { width: 6, height: 3 },
      config: { title: "Active Sessions", refreshInterval: 10 },
    },
    {
      id: "bandwidth-1",
      type: "bandwidth-gauge",
      position: { x: 6, y: 0 },
      size: { width: 6, height: 3 },
      config: { title: "Bandwidth Usage", refreshInterval: 5 },
    },
    {
      id: "traffic-1",
      type: "network-traffic",
      position: { x: 0, y: 3 },
      size: { width: 8, height: 4 },
      config: { title: "Network Traffic", refreshInterval: 5 },
    },
    {
      id: "resources-1",
      type: "system-resources",
      position: { x: 8, y: 3 },
      size: { width: 4, height: 4 },
      config: { title: "System Resources", refreshInterval: 10 },
    },
  ]);

  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const { showSuccess } = useToast();
  const { confirmAction } = useConfirmAction();

  // === DASHBOARD ACTIONS ===

  const handleRefreshAll = useCallback(() => {
    console.info("Refreshing all widgets...");
    // Trigger refresh for all widgets
    window.location.reload();
  }, []);

  const handleSaveDashboard = useCallback(() => {
    saveCurrentDashboard(widgets, undefined);
    setLastSaved(new Date());
    console.info("Dashboard saved!");
  }, [widgets]);

  const handleExportDashboard = useCallback(() => {
    exportDashboard(widgets, undefined);
    console.info("Dashboard exported!");
  }, [widgets]);

  const handleImportDashboard = useCallback(async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const imported = await importDashboard(file);
        if (imported) {
          setWidgets(imported.widgets);
          console.info("Dashboard imported!");
        }
      }
    };
    input.click();
  }, []);

  const handleShareDashboard = useCallback(async () => {
    await copyShareableUrl(widgets, undefined);
    console.info("Dashboard URL copied to clipboard!");
  }, [widgets]);

  const handleClearDashboard = useCallback(() => {
    confirmAction({
      title: "Clear Dashboard?",
      message: "Are you sure you want to remove all widgets from the dashboard? This action cannot be undone.",
      type: 'danger',
      confirmLabel: 'Clear All',
      onConfirm: () => {
        setWidgets([]);
        showSuccess("Dashboard Cleared", "All widgets have been removed.");
      }
    });
  }, [confirmAction, showSuccess]);

  const defaultWidgetConfigs: Record<string, Record<string, unknown>> = useMemo(() => ({}), []);

  const handleAddWidget = useCallback((widgetType: string) => {
    const newWidget: WidgetConfig = {
      id: `${widgetType}-${Date.now()}`,
      type: widgetType,
      position: { x: 0, y: widgets.length * 3 },
      size: { width: 6, height: 3 },
      config: defaultWidgetConfigs[widgetType] ?? { refreshInterval: 10 },
    };
    setWidgets((prev) => [...prev, newWidget]);
    console.info(`Added widget: ${widgetType}`);
  }, [defaultWidgetConfigs, widgets.length]);

  const handleLoadTemplate = useCallback((templateId: string) => {
    const template = getTemplate(templateId);
    if (template) {
      setWidgets(template.widgets);
      setSelectedTemplate(templateId);
      console.info(`Loaded template: ${template.name}`);
    }
  }, []);

  // Auto-save setup
  React.useEffect(() => {
    if (autoSaveEnabled) {
      const cleanup = enableAutoSave(() => ({ widgets, preferences: undefined }), 3000);
      return cleanup;
    }
  }, [autoSaveEnabled, widgets]);

  // Command palette commands
  const commands = useMemo(
    () => [
      ...buildWidgetCommands(handleAddWidget),
      ...buildDashboardCommands({
        onRefresh: handleRefreshAll,
        onSave: handleSaveDashboard,
        onExport: handleExportDashboard,
        onImport: handleImportDashboard,
        onShare: handleShareDashboard,
        onClear: handleClearDashboard,
        onSettings: () => console.info("Open settings"),
      }),
    ],
    [
      handleAddWidget,
      handleRefreshAll,
      handleSaveDashboard,
      handleExportDashboard,
      handleImportDashboard,
      handleShareDashboard,
      handleClearDashboard,
    ]
  );

  // === RENDER MOBILE LAYOUT ===
  if (isMobile) {
    return (
      <>
        <MobileDashboardLayout
          onRefresh={handleRefreshAll}
        >
          {widgets.map((widget) => {
            const WidgetComponent = WIDGET_COMPONENTS[widget.type as keyof typeof WIDGET_COMPONENTS];
            return WidgetComponent ? (
              <div key={widget.id} className="w-full">
                <WidgetComponent
                  id={widget.id}
                  title={widget.config?.title as string}
                  config={widget.config}
                />
              </div>
            ) : null;
          })}
        </MobileDashboardLayout>
        <CommandPalette key={isCommandOpen ? 'open' : 'closed'} isOpen={isCommandOpen} onClose={closeCommand} commands={commands} />
      </>
    );
  }

  // === RENDER DESKTOP LAYOUT ===
  const templates = getAllTemplates();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white p-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
              Enhanced Dashboard Showcase
            </h1>
            <p className="text-slate-400 mt-2">
              Complete integration: Widgets, Command Palette, Templates, Persistence & Mobile Support
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={openCommand}
              className="gap-2"
            >
              <CommandIcon className="w-4 h-4" />
              <span>Cmd+K</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              className="gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveDashboard}
              className="gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Save</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleShareDashboard}
              className="gap-2"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </Button>
          </div>
        </div>

        {/* Feature Badges */}
        <div className="flex flex-wrap gap-2">
          <FeatureBadge icon={CommandIcon} label="Cmd+K Quick Actions" />
          <FeatureBadge icon={Layout} label="4 Role Templates" />
          <FeatureBadge icon={Download} label="Export/Import" />
          <FeatureBadge icon={Share2} label="URL Sharing" />
          <FeatureBadge icon={Zap} label="Performance Optimized" />
          <FeatureBadge icon={Smartphone} label="Mobile Responsive" />
        </div>

        {lastSaved && (
          <p className="text-xs text-slate-500 mt-2">
            Last saved: {lastSaved.toLocaleTimeString()}
          </p>
        )}
      </motion.div>

      {/* Template Selector */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="mb-6"
      >
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <LayoutDashboard className="w-5 h-5" />
          Quick Templates
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {templates.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              isSelected={selectedTemplate === template.id}
              onSelect={() => handleLoadTemplate(template.id)}
            />
          ))}
        </div>
      </motion.div>

      {/* Widget Grid */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-12 gap-6"
      >
        {widgets.map((widget, index) => {
          const WidgetComponent = WIDGET_COMPONENTS[widget.type as keyof typeof WIDGET_COMPONENTS];
          if (!WidgetComponent) return null;

          return (
            <motion.div
              key={widget.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              className={`col-span-12 lg:col-span-${widget.size.width}`}
              style={{
                gridColumn: `span ${widget.size.width}`,
              }}
            >
              <WidgetComponent
                id={widget.id}
                title={widget.config?.title as string}
                config={widget.config}
              />
            </motion.div>
          );
        })}

        {widgets.length === 0 && (
          <div className="col-span-12 flex flex-col items-center justify-center py-20 text-center">
            <LayoutDashboard className="w-20 h-20 text-slate-600 mb-4" />
            <h3 className="text-2xl font-semibold text-slate-400 mb-2">No widgets yet</h3>
            <p className="text-slate-500 mb-6">
              Press <kbd className="px-2 py-1 bg-slate-800 rounded">Cmd+K</kbd> to add widgets or select a template
            </p>
            <Button onClick={openCommand} className="gap-2">
              <Plus className="w-4 h-4" />
              Add Widget
            </Button>
          </div>
        )}
      </motion.div>

      {/* Command Palette */}
      <CommandPalette key={isCommandOpen ? 'open' : 'closed'} isOpen={isCommandOpen} onClose={closeCommand} commands={commands} />

      {/* Auto-save Toggle (floating) */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.5 }}
        className="fixed bottom-6 right-6 bg-[rgba(2,6,23,0.9)] backdrop-blur-sm rounded-lg p-4 shadow-lg border border-slate-700"
      >
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={autoSaveEnabled}
            onChange={(e) => setAutoSaveEnabled(e.target.checked)}
            className="w-4 h-4 rounded"
          />
          <span className="text-sm">Auto-save enabled</span>
        </label>
      </motion.div>
    </div>
  );
}

// === HELPER COMPONENTS ===

interface FeatureBadgeProps {
  icon: React.ElementType;
  label: string;
}

function FeatureBadge({ icon: Icon, label }: FeatureBadgeProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-[rgba(2,6,23,0.5)] rounded-full border border-[rgba(2,6,23,0.5)]">
      <Icon className="w-3.5 h-3.5 text-blue-400" />
      <span className="text-xs text-slate-300">{label}</span>
    </div>
  );
}

interface TemplateCardProps {
  template: DashboardTemplate;
  isSelected: boolean;
  onSelect: () => void;
}

function TemplateCard({ template, isSelected, onSelect }: TemplateCardProps) {
  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onSelect}
      className={`
        p-4 rounded-lg border-2 transition-all text-left
        ${isSelected
          ? "border-blue-500 bg-blue-500/10"
          : "border-slate-700 bg-[rgba(2,6,23,0.5)] hover:border-slate-600"
        }
      `}
    >
      <div className="flex items-start justify-between mb-2">
        <h3 className="font-semibold text-white">{template.name}</h3>
        <span className="text-xs px-2 py-1 bg-slate-700 rounded">{template.widgets.length} widgets</span>
      </div>
      <p className="text-sm text-slate-400">{template.description}</p>
    </motion.button>
  );
}
