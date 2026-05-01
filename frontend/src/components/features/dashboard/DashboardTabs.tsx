"use client";

import React, { useState } from "react";
import { useWidgetRegistry } from "@/context/WidgetRegistryContext";
import { Button } from "@/components/ui/Button";
import { Plus, X, LayoutDashboard, Settings2, Check, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";

const DASHBOARD_COLORS = [
    { name: "Blue", hex: "#3b82f6", soft: "rgba(59,130,246,0.14)", ring: "rgba(59,130,246,0.38)", legacy: "text-blue-500" },
    { name: "Green", hex: "#10b981", soft: "rgba(16,185,129,0.14)", ring: "rgba(16,185,129,0.32)", legacy: "text-emerald-500" },
    { name: "Purple", hex: "#8b5cf6", soft: "rgba(139,92,246,0.14)", ring: "rgba(139,92,246,0.32)", legacy: "text-purple-500" },
    { name: "Orange", hex: "#f97316", soft: "rgba(249,115,22,0.14)", ring: "rgba(249,115,22,0.32)", legacy: "text-orange-500" },
    { name: "Rose", hex: "#f43f5e", soft: "rgba(244,63,94,0.14)", ring: "rgba(244,63,94,0.32)", legacy: "text-rose-500" },
    { name: "Cyan", hex: "#06b6d4", soft: "rgba(6,182,212,0.14)", ring: "rgba(6,182,212,0.32)", legacy: "text-cyan-400" },
    { name: "Amber", hex: "#f59e0b", soft: "rgba(245,158,11,0.14)", ring: "rgba(245,158,11,0.32)", legacy: "text-amber-500" },
];

const DEFAULT_COLOR = DASHBOARD_COLORS[0];

function hexToRgba(hex: string, alpha: number) {
    const normalized = hex.replace('#', '');
    const bigint = parseInt(normalized.length === 3 ? normalized.split('').map((c) => c + c).join('') : normalized, 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function resolveColor(value?: string) {
    if (!value) return DEFAULT_COLOR;
    const preset = DASHBOARD_COLORS.find((c) => c.hex === value || c.legacy === value);
    if (preset) return preset;
    if (value.startsWith('#')) {
        return {
            name: 'Custom',
            hex: value,
            soft: hexToRgba(value, 0.14),
            ring: hexToRgba(value, 0.32),
        };
    }
    return DEFAULT_COLOR;
}

export function DashboardTabs() {
    const {
        dashboards,
        activeDashboardId,
        switchDashboard,
        createDashboard,
        deleteDashboard,
        updateDashboardMetadata
    } = useWidgetRegistry();

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [newDashboardName, setNewDashboardName] = useState("");
    const [editingId, setEditingId] = useState<string | null>(null);

    const handleCreate = () => {
        if (newDashboardName.trim()) {
            createDashboard(newDashboardName.trim());
            setNewDashboardName("");
            setIsCreateModalOpen(false);
        }
    };

    return (
        <div className="flex flex-col gap-3 mb-6 w-full">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div>
                    <div className="text-[10px] uppercase font-bold tracking-[0.25em] text-blue-500">Workspace</div>
                    <p className="text-[11px] text-zinc-500 font-medium">
                        Centralized layout orchestration and telemetry views.
                    </p>
                </div>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="h-8 px-3 rounded-md border border-dashed border-zinc-800 hover:border-blue-500/50 hover:bg-blue-600/5 text-zinc-400 hover:text-blue-400 transition-all text-[10px] font-bold uppercase tracking-widest"
                >
                    <Plus className="w-3.5 h-3.5 mr-2" />
                    New View
                </Button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
                {dashboards.map(dashboard => {
                    const isActive = dashboard.id === activeDashboardId;
                    const isEditing = editingId === dashboard.id;

                    return (
                        <div key={dashboard.id} className="relative group">
                            <motion.div
                                layoutId={isActive ? "activeTab" : undefined}
                                onClick={() => !isEditing && switchDashboard(dashboard.id)}
                                className={cn(
                                    "relative flex items-center gap-2 md:gap-3 px-3 md:px-4 py-2 md:py-2.5 text-[10px] md:text-[11px] font-bold uppercase tracking-widest rounded-md transition-all cursor-pointer select-none min-w-[120px] md:min-w-[150px] border",
                                    isActive
                                        ? "bg-[#111318] border-blue-600/30 text-blue-500 shadow-2xl"
                                        : "text-zinc-500 hover:text-zinc-300 bg-transparent border-transparent hover:bg-white/5"
                                )}
                            >
                                <div className={cn(
                                    "p-1.5 rounded transition-colors",
                                    isActive ? "bg-blue-600/10" : "bg-zinc-800/50"
                                )}>
                                    <LayoutDashboard className="w-3.5 h-3.5" />
                                </div>

                                {isEditing ? (
                                    <div className="flex-1 min-w-0 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                        <input
                                            autoFocus
                                            value={dashboard.name}
                                            onChange={(e) => updateDashboardMetadata(dashboard.id, { name: e.target.value })}
                                            className="bg-transparent border-b border-blue-500/50 outline-none w-full text-white py-1"
                                            onKeyDown={(e) => e.key === 'Enter' && setEditingId(null)}
                                        />
                                        <Button size="icon" variant="ghost" className="h-5 w-5" onClick={() => setEditingId(null)}>
                                            <Check className="w-3 h-3 text-emerald-500" />
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="flex flex-col min-w-0">
                                        <span className="truncate">
                                            {dashboard.name}
                                        </span>
                                        {dashboard.tags && dashboard.tags.length > 0 && (
                                            <div className="flex items-center gap-1 mt-0.5">
                                                <Tag className="w-2 h-2 opacity-50 text-blue-400" />
                                                <span className="text-[8px] opacity-60 uppercase tracking-widest truncate max-w-[80px] text-zinc-400">
                                                    {dashboard.tags[0]}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                )}
                                
                                {isActive && (
                                    <motion.div
                                        layoutId="activeIndicator"
                                        className={cn("absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.6)]")}
                                    />
                                )}
                            </motion.div>

                            {/* Hover Menu for Quick Actions */}
                            <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center bg-[rgba(0,0,0,0.8)] rounded-lg backdrop-blur-sm border border-[rgba(255,255,255,0.1)]">
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 hover:text-primary"
                                    onClick={(e) => { e.stopPropagation(); setEditingId(dashboard.id); }}
                                >
                                    <Settings2 className="w-3 h-3" />
                                </Button>
                                <div className="h-3 w-[1px] bg-[rgba(255,255,255,0.1)]" />
                                {dashboards.length > 1 && (
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-6 w-6 hover:text-destructive"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (confirm(`Delete dashboard "${dashboard.name}"?`)) {
                                                deleteDashboard(dashboard.id);
                                            }
                                        }}
                                    >
                                        <X className="w-3 h-3" />
                                    </Button>
                                )}
                            </div>

                            {/* Color Picker (Only when editing) */}
                            <AnimatePresence>
                                {isEditing && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full left-0 mt-2 p-2 bg-zinc-950 border border-[rgba(255,255,255,0.1)] rounded-xl shadow-2xl z-50 min-w-[200px]"
                                    >
                                        <div className="text-xs font-medium text-muted-foreground mb-2 px-1">Theme Color</div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {DASHBOARD_COLORS.map(color => (
                                                <button
                                                    key={color.name}
                                                    onClick={() => updateDashboardMetadata(dashboard.id, { color: color.hex })}
                                                    className="w-7 h-7 rounded-full border border-[rgba(255,255,255,0.1)] transition-transform hover:scale-110 flex items-center justify-center"
                                                    style={{ background: `radial-gradient(circle at 30% 30%, ${color.soft}, ${color.hex})`, boxShadow: dashboard.color === color.hex ? `0 0 0 2px ${color.ring}` : undefined }}
                                                    title={color.name}
                                                >
                                                    {dashboard.color === color.hex && <Check className="w-3 h-3 text-white" />}
                                                </button>
                                            ))}
                                        </div>
                                        <div className="mt-3">
                                            <div className="text-xs font-medium text-muted-foreground mb-1.5 px-1">Tags (Comma separated)</div>
                                            <input 
                                                className="w-full bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-md px-2 py-1 text-xs text-white focus:border-[rgba(6,182,212,0.5)] outline-none"
                                                placeholder="ops, security, main..."
                                                value={dashboard.tags?.join(", ") || ""}
                                                onChange={(e) => updateDashboardMetadata(dashboard.id, { 
                                                    tags: e.target.value.split(",").map(t => t.trim()).filter(Boolean) 
                                                })}
                                            />
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    );
                })}

            </div>
            <div className="hidden md:block h-px w-full bg-[rgba(255,255,255,0.1)]" />

            {/* Create Modal */}
            <AnimatePresence>
                {isCreateModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
                        onClick={() => setIsCreateModalOpen(false)}>
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            onClick={e => e.stopPropagation()}
                            className="bg-zinc-950 border border-[rgba(255,255,255,0.1)] p-6 rounded-2xl w-full max-w-sm shadow-2xl"
                        >
                            <h3 className="text-lg font-bold mb-4">Create New Dashboard</h3>
                            <input
                                autoFocus
                                value={newDashboardName}
                                onChange={(e) => setNewDashboardName(e.target.value)}
                                placeholder="Dashboard Name (e.g., Security Ops)"
                                className="w-full bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2 mb-4 focus:outline-none focus:border-primary"
                                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                            />
                            <div className="flex justify-end gap-2">
                                <Button variant="ghost" onClick={() => setIsCreateModalOpen(false)}>Cancel</Button>
                                <Button onClick={handleCreate}>Create Dashboard</Button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
