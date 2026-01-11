"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Settings, X, Eye, EyeOff, RotateCcw, Save, GripVertical, LayoutGrid, Trash2 } from "lucide-react";
import { useState } from "react";
import type { WidgetConfig } from "@/context/WidgetContext";
import { useWidgets } from "@/context/WidgetContext";
// Reserved: WIDGET_REGISTRY available at @/components/dashboard/widgets/WidgetRegistry
import { GlassCard } from "./GlassCard";

// =============================================================================
// WIDGET SETTINGS PANEL
// =============================================================================

export function WidgetSettingsPanel() {
    const {
        layouts,
        activeLayout,
        setActiveLayout,
        toggleWidget,
        removeWidget,
        resetLayout,
        saveLayout,
        isEditMode,
        setEditMode,
    } = useWidgets();

    const [isOpen, setIsOpen] = useState(false);

    if (!activeLayout) return null;

    return (
        <>
            {/* Toggle Button */}
            <button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 z-50 p-4 rounded-2xl shadow-xl transition-all hover:scale-105 active:scale-95"
                style={{
                    background: "var(--gradient-primary)",
                    boxShadow: "0 4px 20px rgba(99, 102, 241, 0.4)",
                }}
                title="Widget Settings"
            >
                <Settings className="w-6 h-6 text-white" />
            </button>

            {/* Panel Overlay */}
            <AnimatePresence>
                {isOpen && (
                    <>
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsOpen(false)}
                            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
                        />

                        {/* Panel */}
                        <motion.div
                            initial={{ x: "100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "100%" }}
                            transition={{ type: "spring", damping: 25, stiffness: 300 }}
                            className="fixed right-0 top-0 h-full w-96 z-50 overflow-y-auto"
                            style={{
                                backgroundColor: "var(--color-sidebar)",
                                borderLeft: "1px solid var(--color-border)",
                            }}
                        >
                            {/* Header */}
                            <div className="p-6 border-b" style={{ borderColor: "var(--color-border)" }}>
                                <div className="flex items-center justify-between">
                                    <h2 className="text-xl font-bold flex items-center gap-2" style={{ color: "var(--color-foreground)" }}>
                                        <LayoutGrid className="w-5 h-5" style={{ color: "var(--color-primary)" }} />
                                        Widget Settings
                                    </h2>
                                    <button
                                        onClick={() => setIsOpen(false)}
                                        className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                                        style={{ color: "var(--color-foreground-muted)" }}
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                                <p className="text-sm mt-2" style={{ color: "var(--color-foreground-muted)" }}>
                                    Customize your dashboard widgets
                                </p>
                            </div>

                            {/* Layout Selector */}
                            <div className="p-4 border-b" style={{ borderColor: "var(--color-border)" }}>
                                <label className="text-xs font-semibold uppercase tracking-wider mb-2 block" style={{ color: "var(--color-foreground-muted)" }}>
                                    Layout
                                </label>
                                <select
                                    value={activeLayout.id}
                                    onChange={(e) => setActiveLayout(e.target.value)}
                                    className="w-full px-4 py-2 rounded-xl border text-sm"
                                    style={{
                                        backgroundColor: "var(--color-background-secondary)",
                                        borderColor: "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }}
                                >
                                    {layouts.map((layout) => (
                                        <option key={layout.id} value={layout.id}>
                                            {layout.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Edit Mode Toggle */}
                            <div className="p-4 border-b" style={{ borderColor: "var(--color-border)" }}>
                                <label className="flex items-center justify-between cursor-pointer">
                                    <span className="text-sm font-medium" style={{ color: "var(--color-foreground)" }}>
                                        Edit Mode
                                    </span>
                                    <button
                                        onClick={() => setEditMode(!isEditMode)}
                                        className={`w-12 h-6 rounded-full transition-colors ${isEditMode ? "bg-indigo-500" : "bg-gray-600"}`}
                                    >
                                        <motion.div
                                            className="w-5 h-5 bg-white rounded-full shadow-md"
                                            animate={{ x: isEditMode ? 26 : 2 }}
                                            transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                        />
                                    </button>
                                </label>
                                <p className="text-xs mt-1" style={{ color: "var(--color-foreground-muted)" }}>
                                    Enable to drag and reorder widgets
                                </p>
                            </div>

                            {/* Widget List */}
                            <div className="p-4">
                                <label className="text-xs font-semibold uppercase tracking-wider mb-3 block" style={{ color: "var(--color-foreground-muted)" }}>
                                    Widgets ({activeLayout.widgets.filter(w => w.visible).length}/{activeLayout.widgets.length})
                                </label>
                                <div className="space-y-2">
                                    {activeLayout.widgets
                                        .sort((a, b) => a.order - b.order)
                                        .map((widget) => (
                                            <WidgetListItem
                                                key={widget.id}
                                                widget={widget}
                                                onToggle={() => toggleWidget(widget.id)}
                                                onRemove={() => removeWidget(widget.id)}
                                                isEditMode={isEditMode}
                                            />
                                        ))}
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="p-4 border-t mt-auto" style={{ borderColor: "var(--color-border)" }}>
                                <div className="flex gap-2">
                                    <button
                                        onClick={resetLayout}
                                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl border transition-colors hover:bg-white/5"
                                        style={{
                                            borderColor: "var(--color-border)",
                                            color: "var(--color-foreground-muted)",
                                        }}
                                    >
                                        <RotateCcw className="w-4 h-4" />
                                        Reset
                                    </button>
                                    <button
                                        onClick={() => {
                                            saveLayout();
                                            setIsOpen(false);
                                        }}
                                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-medium transition-all hover:scale-[1.02]"
                                        style={{
                                            background: "var(--gradient-primary)",
                                            color: "white",
                                        }}
                                    >
                                        <Save className="w-4 h-4" />
                                        Save
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
}

// =============================================================================
// WIDGET LIST ITEM
// =============================================================================

function WidgetListItem({ widget, onToggle, onRemove, isEditMode }: {
    widget: WidgetConfig;
    onToggle: () => void;
    onRemove: () => void;
    isEditMode: boolean;
}) {
    const sizeLabels: Record<string, string> = {
        small: "S",
        medium: "M",
        large: "L",
        full: "XL",
    };

    return (
        <GlassCard className="p-3 group">
            <div className="flex items-center gap-3">
                {isEditMode ? (
                    <GripVertical className="w-4 h-4 cursor-grab active:cursor-grabbing" style={{ color: "var(--color-foreground-muted)" }} />
                ) : (
                    <div className="w-4" />
                )}

                <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: widget.visible ? "var(--color-foreground)" : "var(--color-foreground-muted)" }}>
                        {widget.name}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                        <span
                            className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded"
                            style={{
                                backgroundColor: "var(--color-primary-glow)",
                                color: "var(--color-primary)",
                            }}
                        >
                            {widget.type}
                        </span>
                        <span
                            className="px-1.5 py-0.5 text-[10px] font-bold rounded"
                            style={{
                                backgroundColor: "var(--color-background-secondary)",
                                color: "var(--color-foreground-muted)",
                            }}
                        >
                            {sizeLabels[widget.size]}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-1">
                    <button
                        onClick={onToggle}
                        className="p-1.5 rounded-lg transition-colors hover:bg-white/10"
                        style={{ color: widget.visible ? "var(--color-primary)" : "var(--color-foreground-muted)" }}
                        title={widget.visible ? "Hide" : "Show"}
                    >
                        {widget.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    {isEditMode && (
                        <button
                            onClick={onRemove}
                            className="p-1.5 rounded-lg transition-colors hover:bg-red-500/10 text-red-400 hover:text-red-300"
                            title="Remove Widget"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>
        </GlassCard>
    );
}
