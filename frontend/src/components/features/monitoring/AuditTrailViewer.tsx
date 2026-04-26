"use client";

/**
 * CNIAP Audit Trail Viewer
 * Enterprise-grade audit log viewer
 *
 * Features:
 * - Chronological action history
 * - Filterable by action type, performer, target
 * - Expandable details with raw data
 * - Export capability
 */

import { cn } from "@/lib/utils";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";
import { AnimatePresence, motion } from "framer-motion";
import {
    Activity,
    ArrowDownToLine,
    ChevronDown,
    Download,
    Key,
    RefreshCw,
    Search,
    Server,
    Shield,
    User,
    Zap,
} from "lucide-react";
import React, { useState } from "react";

// =============================================================================
// TYPES
// =============================================================================

export type AuditActionType =
    | "auth.login"
    | "auth.logout"
    | "auth.failure"
    | "user.create"
    | "user.update"
    | "user.delete"
    | "user.disconnect"
    | "policy.create"
    | "policy.update"
    | "policy.delete"
    | "policy.apply"
    | "coa.disconnect"
    | "coa.reauth"
    | "config.change"
    | "system.restart"
    | "system.backup";

export type AuditSeverity = "info" | "warning" | "critical";

interface AuditEntry {
    id: string;
    timestamp: string;
    action: AuditActionType;
    category: "auth" | "user" | "policy" | "coa" | "config" | "system";
    severity: AuditSeverity;
    performer: {
        id: string;
        name: string;
        type: "user" | "system" | "api";
    };
    target?: {
        id: string;
        type: string;
        name: string;
    };
    description: string;
    details?: Record<string, unknown>;
    ipAddress?: string;
    userAgent?: string;
    result: "success" | "failure";
    errorMessage?: string;
}

// =============================================================================
// CONFIGURATION
// =============================================================================

const actionConfig: Record<string, {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
}> = {
    "auth.login": { label: "Login", icon: Key, color: "text-emerald-400", bgColor: "bg-[rgba(16,185,129,0.1)]" },
    "auth.logout": { label: "Logout", icon: Key, color: "text-gray-400", bgColor: "bg-[rgba(107,114,128,0.1)]" },
    "auth.failure": { label: "Auth Failure", icon: Key, color: "text-red-400", bgColor: "bg-red-500/10" },
    "user.create": { label: "User Created", icon: User, color: "text-blue-400", bgColor: "bg-blue-500/10" },
    "user.update": { label: "User Updated", icon: User, color: "text-cyan-400", bgColor: "bg-[rgba(6,182,212,0.1)]" },
    "user.delete": { label: "User Deleted", icon: User, color: "text-red-400", bgColor: "bg-red-500/10" },
    "user.disconnect": { label: "User Disconnected", icon: User, color: "text-amber-400", bgColor: "bg-amber-500/10" },
    "policy.create": { label: "Policy Created", icon: Shield, color: "text-blue-400", bgColor: "bg-blue-500/10" },
    "policy.update": { label: "Policy Updated", icon: Shield, color: "text-cyan-400", bgColor: "bg-[rgba(6,182,212,0.1)]" },
    "policy.delete": { label: "Policy Deleted", icon: Shield, color: "text-red-400", bgColor: "bg-red-500/10" },
    "policy.apply": { label: "Policy Applied", icon: Shield, color: "text-emerald-400", bgColor: "bg-[rgba(16,185,129,0.1)]" },
    "coa.disconnect": { label: "CoA Disconnect", icon: Zap, color: "text-orange-400", bgColor: "bg-orange-500/10" },
    "coa.reauth": { label: "CoA Re-auth", icon: Zap, color: "text-amber-400", bgColor: "bg-amber-500/10" },
    "config.change": { label: "Config Changed", icon: Server, color: "text-violet-400", bgColor: "bg-violet-500/10" },
    "system.restart": { label: "System Restart", icon: RefreshCw, color: "text-red-400", bgColor: "bg-red-500/10" },
    "system.backup": { label: "System Backup", icon: ArrowDownToLine, color: "text-blue-400", bgColor: "bg-blue-500/10" },
};

const severityColors: Record<AuditSeverity, string> = {
    info: "text-blue-400 border-blue-500/30",
    warning: "text-amber-400 border-amber-500/30",
    critical: "text-red-400 border-red-500/30",
};

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface AuditEntryRowProps {
    entry: AuditEntry;
    isExpanded: boolean;
    onToggle: () => void;
}

const AuditEntryRow: React.FC<AuditEntryRowProps> = ({ entry, isExpanded, onToggle }) => {
    const config = actionConfig[entry.action] || {
        label: entry.action,
        icon: Activity,
        color: "text-gray-400",
        bgColor: "bg-[rgba(107,114,128,0.1)]",
    };
    const Icon = config.icon;

    return (
        <div className="border-b border-[rgba(255,255,255,0.05)] last:border-0">
            {/* Main Row */}
            <div
                className="flex items-center gap-4 p-3 hover:bg-[rgba(255,255,255,0.02)] cursor-pointer transition-colors"
                onClick={onToggle}
            >
                {/* Icon */}
                <div className={cn("p-2 rounded-lg shrink-0", config.bgColor)}>
                    <Icon className={cn("w-4 h-4", config.color)} />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <span className={cn("text-sm font-semibold", config.color)}>{config.label}</span>
                        {entry.result === "failure" && (
                            <span className="px-1.5 py-0.5 text-[9px] uppercase tracking-wide rounded bg-red-500/10 text-red-400 border border-red-500/30">
                                Failed
                            </span>
                        )}
                        <span className={cn(
                            "px-1.5 py-0.5 text-[9px] uppercase tracking-wide rounded border",
                            severityColors[entry.severity]
                        )}>
                            {entry.severity}
                        </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5 truncate">{entry.description}</p>
                </div>

                {/* Target */}
                {entry.target && (
                    <div className="hidden md:block text-right">
                        <p className="text-xs text-gray-500">Target</p>
                        <p className="text-sm text-white font-mono truncate max-w-37.5">{entry.target.name}</p>
                    </div>
                )}

                {/* Performer */}
                <div className="hidden sm:block text-right">
                    <p className="text-xs text-gray-500">By</p>
                    <p className="text-sm text-white">{entry.performer.name}</p>
                </div>

                {/* Timestamp */}
                <div className="text-right shrink-0">
                    <p className="text-xs text-gray-500 font-mono">
                        {new Date(entry.timestamp).toLocaleDateString()}
                    </p>
                    <p className="text-xs text-gray-400 font-mono">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                    </p>
                </div>

                {/* Expand Icon */}
                <ChevronDown
                    className={cn(
                        "w-4 h-4 text-gray-500 transition-transform shrink-0",
                        isExpanded && "rotate-180"
                    )}
                />
            </div>

            {/* Expanded Details */}
            <AnimatePresence>
                {isExpanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="px-4 pb-4 space-y-3 bg-[rgba(255,255,255,0.01)]">
                            {/* Meta Info */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                    <p className="text-[10px] uppercase text-gray-500 mb-1">Entry ID</p>
                                    <p className="text-xs font-mono text-gray-300">{entry.id}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase text-gray-500 mb-1">IP Address</p>
                                    <p className="text-xs font-mono text-gray-300">{entry.ipAddress || "N/A"}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase text-gray-500 mb-1">Performer Type</p>
                                    <p className="text-xs text-gray-300 capitalize">{entry.performer.type}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase text-gray-500 mb-1">Category</p>
                                    <p className="text-xs text-gray-300 capitalize">{entry.category}</p>
                                </div>
                            </div>

                            {/* Error Message */}
                            {entry.errorMessage && (
                                <div className="p-2 rounded bg-red-500/5 border border-red-500/20">
                                    <p className="text-[10px] uppercase text-red-400 mb-1">Error Message</p>
                                    <p className="text-xs text-red-300">{entry.errorMessage}</p>
                                </div>
                            )}

                            {/* Details */}
                            {entry.details && Object.keys(entry.details).length > 0 && (
                                <div>
                                    <p className="text-[10px] uppercase text-gray-500 mb-2">Details</p>
                                    <div className="p-2 rounded bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]">
                                        <pre className="text-[10px] text-gray-400 font-mono overflow-x-auto">
                                            {JSON.stringify(entry.details, null, 2)}
                                        </pre>
                                    </div>
                                </div>
                            )}

                            {/* User Agent */}
                            {entry.userAgent && (
                                <div>
                                    <p className="text-[10px] uppercase text-gray-500 mb-1">User Agent</p>
                                    <p className="text-[10px] text-gray-500 font-mono truncate">{entry.userAgent}</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

interface AuditTrailViewerProps {
    entries: AuditEntry[];
    title?: string;
    showFilters?: boolean;
    showExport?: boolean;
    onLoadMore?: () => void;
    hasMore?: boolean;
    loading?: boolean;
    className?: string;
}

export const AuditTrailViewer: React.FC<AuditTrailViewerProps> = ({
    entries,
    title = "Audit Trail",
    showFilters = true,
    showExport = true,
    onLoadMore,
    hasMore = false,
    loading = false,
    className,
}) => {
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [selectedSeverity, setSelectedSeverity] = useState<string>("all");

    const categories = ["all", "auth", "user", "policy", "coa", "config", "system"];
    const severities = ["all", "info", "warning", "critical"];

    const filteredEntries = entries.filter(entry => {
        const matchesSearch = searchQuery === "" ||
            entry.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
            entry.performer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            entry.target?.name.toLowerCase().includes(searchQuery.toLowerCase());

        const matchesCategory = selectedCategory === "all" || entry.category === selectedCategory;
        const matchesSeverity = selectedSeverity === "all" || entry.severity === selectedSeverity;

        return matchesSearch && matchesCategory && matchesSeverity;
    });

    const handleExport = () => {
        const data = JSON.stringify(filteredEntries, null, 2);
        const blob = new Blob([data], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `audit-trail-${new Date().toISOString().split("T")[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className={cn("rounded-xl border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.02)] overflow-hidden", className)}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.05)]">
                <div className="flex items-center gap-3">
                    <Activity className="w-5 h-5 text-gray-400" />
                    <h3 className="text-lg font-semibold text-white">{title}</h3>
                    <span className="text-xs text-gray-500 px-2 py-0.5 rounded bg-[rgba(255,255,255,0.05)]">
                        {filteredEntries.length} entries
                    </span>
                </div>
                {showExport && (
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        Export
                    </button>
                )}
            </div>

            {/* Filters */}
            {showFilters && (
                <div className="flex flex-wrap items-center gap-3 p-4 border-b border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.01)]">
                    {/* Search */}
                    <div className="relative flex-1 min-w-50">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                        <input
                            type="text"
                            placeholder="Search audit logs..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-9 pl-10 pr-4 rounded-lg text-sm bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.1)] text-white placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                    </div>

                    {/* Category Filter */}
                    <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="h-9 px-3 rounded-lg text-sm bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.1)] text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    >
                        {categories.map(cat => (
                            <option key={cat} value={cat} className="bg-gray-900">
                                {cat === "all" ? "All Categories" : cat.charAt(0).toUpperCase() + cat.slice(1)}
                            </option>
                        ))}
                    </select>

                    {/* Severity Filter */}
                    <select
                        value={selectedSeverity}
                        onChange={(e) => setSelectedSeverity(e.target.value)}
                        className="h-9 px-3 rounded-lg text-sm bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.1)] text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    >
                        {severities.map(sev => (
                            <option key={sev} value={sev} className="bg-gray-900">
                                {sev === "all" ? "All Severities" : sev.charAt(0).toUpperCase() + sev.slice(1)}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            {/* Entries */}
            <div className="divide-y divide-[rgba(255,255,255,0.05)]">
                {filteredEntries.length === 0 ? (
                    <div className="py-12">
                        <WidgetStates.Empty
                            variant="no-results"
                            title="No entries found"
                            message="Try adjusting your filters or search query."
                            help="Filtering is applied to event type, severity, and time range."
                        />
                    </div>
                ) : (
                    filteredEntries.map((entry) => (
                        <AuditEntryRow
                            key={entry.id}
                            entry={entry}
                            isExpanded={expandedId === entry.id}
                            onToggle={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                        />
                    ))
                )}
            </div>

            {/* Load More */}
            {hasMore && onLoadMore && (
                <div className="p-4 border-t border-[rgba(255,255,255,0.05)]">
                    <button
                        onClick={onLoadMore}
                        disabled={loading}
                        className="w-full py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-colors disabled:opacity-[0.5]"
                    >
                        {loading ? "Loading..." : "Load More"}
                    </button>
                </div>
            )}
        </div>
    );
};

export default AuditTrailViewer;
