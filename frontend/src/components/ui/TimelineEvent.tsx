"use client";

/**
 * CNIAP Timeline Event Component
 * Unified timeline for user/device activity
 *
 * Combines:
 * - Authentication events
 * - Accounting events
 * - Policy events
 * - Action events
 * - System events
 */

import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import {
    Activity,
    AlertTriangle,
    ChevronDown,
    Clock,
    CreditCard,
    ExternalLink,
    Key,
    Shield,
    Zap
} from "lucide-react";
import React, { useState } from "react";

// =============================================================================
// TYPES
// =============================================================================

export type EventCategory = "auth" | "accounting" | "policy" | "action" | "system" | "security";
export type EventSeverity = "info" | "success" | "warning" | "error";

interface EventDetail {
    label: string;
    value: string | number;
    isCode?: boolean;
}

interface TimelineEventData {
    id: string;
    timestamp: string;
    category: EventCategory;
    severity: EventSeverity;
    title: string;
    description?: string;
    icon?: React.ElementType;
    details?: EventDetail[];
    relatedId?: string;
    relatedType?: "user" | "device" | "policy" | "session";
    source?: string;
    expandable?: boolean;
    rawData?: Record<string, unknown>;
}

// =============================================================================
// CONFIGURATION
// =============================================================================

const categoryConfig: Record<EventCategory, {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
}> = {
    auth: {
        label: "Authentication",
        icon: Key,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
    },
    accounting: {
        label: "Accounting",
        icon: CreditCard,
        color: "text-violet-400",
        bgColor: "bg-violet-500/10",
    },
    policy: {
        label: "Policy",
        icon: Shield,
        color: "text-cyan-400",
        bgColor: "bg-[rgba(6,182,212,0.1)]",
    },
    action: {
        label: "Action",
        icon: Zap,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
    },
    system: {
        label: "System",
        icon: Activity,
        color: "text-gray-400",
        bgColor: "bg-[rgba(107,114,128,0.1)]",
    },
    security: {
        label: "Security",
        icon: AlertTriangle,
        color: "text-red-400",
        bgColor: "bg-red-500/10",
    },
};

const severityConfig: Record<EventSeverity, {
    color: string;
    borderColor: string;
    dotColor: string;
}> = {
    info: {
        color: "text-blue-400",
        borderColor: "border-blue-500/30",
        dotColor: "bg-blue-500",
    },
    success: {
        color: "text-emerald-400",
        borderColor: "border-[rgba(16,185,129,0.3)]",
        dotColor: "bg-emerald-500",
    },
    warning: {
        color: "text-amber-400",
        borderColor: "border-amber-500/30",
        dotColor: "bg-amber-500",
    },
    error: {
        color: "text-red-400",
        borderColor: "border-red-500/30",
        dotColor: "bg-red-500",
    },
};

// Event type icons (for reference)
// Available icons: UserCheck, UserX, LogOut, LogIn, Play, XCircle, RefreshCw, Shield, Ban, Upload, Download, Wifi, Network

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface EventIconProps {
    event: TimelineEventData;
    size?: "sm" | "md" | "lg";
}

const EventIcon: React.FC<EventIconProps> = ({ event, size = "md" }) => {
    const category = categoryConfig[event.category];
    const _severity = severityConfig[event.severity]; // Used for potential future styling
    const Icon = event.icon || category.icon;

    const sizeClasses = {
        sm: "w-6 h-6",
        md: "w-8 h-8",
        lg: "w-10 h-10",
    };

    const iconSizes = {
        sm: "w-3 h-3",
        md: "w-4 h-4",
        lg: "w-5 h-5",
    };

    return (
        <div className={cn(
            "relative flex items-center justify-center rounded-full border",
            sizeClasses[size],
            category.bgColor,
            severityConfig[event.severity].borderColor
        )}>
            <Icon className={cn(iconSizes[size], category.color)} />
        </div>
    );
};

interface EventDetailsProps {
    details: EventDetail[];
}

const EventDetails: React.FC<EventDetailsProps> = ({ details }) => {
    return (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mt-2 pt-2 border-t border-[rgba(255,255,255,0.05)]">
            {details.map((detail, idx) => (
                <div key={idx} className="flex flex-col">
                    <span className="text-[10px] uppercase tracking-wide text-gray-500">{detail.label}</span>
                    <span className={cn(
                        "text-xs text-white",
                        detail.isCode && "font-mono bg-[rgba(255,255,255,0.05)] px-1 py-0.5 rounded"
                    )}>
                        {detail.value}
                    </span>
                </div>
            ))}
        </div>
    );
};

// =============================================================================
// SINGLE EVENT COMPONENT
// =============================================================================

interface TimelineEventItemProps {
    event: TimelineEventData;
    isLast?: boolean;
    showCategory?: boolean;
    onExpand?: (id: string) => void;
}

export const TimelineEventItem: React.FC<TimelineEventItemProps> = ({
    event,
    isLast = false,
    showCategory = true,
    onExpand,
}) => {
    const [isExpanded, setIsExpanded] = useState(false);
    const category = categoryConfig[event.category];
    const _severity = severityConfig[event.severity];

    const handleExpand = () => {
        if (event.expandable) {
            setIsExpanded(!isExpanded);
            onExpand?.(event.id);
        }
    };

    return (
        <div className="relative flex gap-4">
            {/* Timeline Line */}
            {!isLast && (
                <div className="absolute left-4 top-10 bottom-0 w-px bg-linear-to-b from-[rgba(255,255,255,0.2)] to-transparent" />
            )}

            {/* Event Icon */}
            <div className="relative z-10 shrink-0">
                <EventIcon event={event} />
            </div>

            {/* Event Content */}
            <div
                className={cn(
                    "flex-1 pb-6 group",
                    event.expandable && "cursor-pointer"
                )}
                onClick={handleExpand}
            >
                {/* Header */}
                <div className="flex items-start justify-between">
                    <div className="flex-1">
                        <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold text-white">{event.title}</h4>
                            {showCategory && (
                                <span className={cn(
                                    "text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded",
                                    category.bgColor,
                                    category.color
                                )}>
                                    {category.label}
                                </span>
                            )}
                        </div>
                        {event.description && (
                            <p className="text-xs text-gray-400 mt-0.5">{event.description}</p>
                        )}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-gray-500">
                        <Clock className="w-3 h-3" />
                        <span className="font-mono">{new Date(event.timestamp).toLocaleString()}</span>
                        {event.expandable && (
                            <ChevronDown
                                className={cn(
                                    "w-4 h-4 transition-transform",
                                    isExpanded && "rotate-180"
                                )}
                            />
                        )}
                    </div>
                </div>

                {/* Details (always visible) */}
                {event.details && !event.expandable && (
                    <EventDetails details={event.details} />
                )}

                {/* Expandable Details */}
                <AnimatePresence>
                    {event.expandable && isExpanded && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                        >
                            {event.details && <EventDetails details={event.details} />}

                            {/* Raw Data */}
                            {event.rawData && (
                                <div className="mt-3 p-2 rounded bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.05)]">
                                    <p className="text-[10px] uppercase tracking-wide text-gray-500 mb-1">Raw Data</p>
                                    <pre className="text-[10px] text-gray-400 font-mono overflow-x-auto">
                                        {JSON.stringify(event.rawData, null, 2)}
                                    </pre>
                                </div>
                            )}

                            {/* Related Link */}
                            {event.relatedId && event.relatedType && (
                                <button className="flex items-center gap-1.5 mt-2 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                                    <ExternalLink className="w-3 h-3" />
                                    View {event.relatedType}: {event.relatedId}
                                </button>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Source */}
                {event.source && (
                    <p className="text-[10px] text-gray-600 mt-1">
                        Source: {event.source}
                    </p>
                )}
            </div>
        </div>
    );
};

// =============================================================================
// TIMELINE COMPONENT
// =============================================================================

interface UnifiedTimelineProps {
    events: TimelineEventData[];
    title?: string;
    filterByCategory?: EventCategory[];
    filterBySeverity?: EventSeverity[];
    showFilters?: boolean;
    maxEvents?: number;
    className?: string;
    onLoadMore?: () => void;
    hasMore?: boolean;
}

export const UnifiedTimeline: React.FC<UnifiedTimelineProps> = ({
    events,
    title = "Activity Timeline",
    filterByCategory,
    filterBySeverity,
    showFilters = false,
    maxEvents = 50,
    className,
    onLoadMore,
    hasMore = false,
}) => {
    const [selectedCategories, setSelectedCategories] = useState<EventCategory[]>(
        filterByCategory || Object.keys(categoryConfig) as EventCategory[]
    );
    const [selectedSeverities, _setSelectedSeverities] = useState<EventSeverity[]>(
        filterBySeverity || Object.keys(severityConfig) as EventSeverity[]
    );

    const filteredEvents = events
        .filter(e => selectedCategories.includes(e.category))
        .filter(e => selectedSeverities.includes(e.severity))
        .slice(0, maxEvents);

    return (
        <div className={cn("rounded-xl border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.02)] overflow-hidden", className)}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.05)]">
                <div className="flex items-center gap-3">
                    <Activity className="w-5 h-5 text-gray-400" />
                    <h3 className="text-lg font-semibold text-white">{title}</h3>
                    <span className="text-xs text-gray-500 px-2 py-0.5 rounded bg-[rgba(255,255,255,0.05)]">
                        {filteredEvents.length} events
                    </span>
                </div>
            </div>

            {/* Filters */}
            {showFilters && (
                <div className="flex flex-wrap gap-2 p-4 border-b border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.01)]">
                    {/* Category Filters */}
                    {(Object.entries(categoryConfig) as [EventCategory, typeof categoryConfig[EventCategory]][]).map(([key, config]) => (
                        <button
                            key={key}
                            onClick={() => {
                                if (selectedCategories.includes(key)) {
                                    setSelectedCategories(selectedCategories.filter(c => c !== key));
                                } else {
                                    setSelectedCategories([...selectedCategories, key]);
                                }
                            }}
                            className={cn(
                                "flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium transition-all",
                                selectedCategories.includes(key)
                                    ? cn(config.bgColor, config.color)
                                    : "bg-[rgba(255,255,255,0.05)] text-gray-500 hover:bg-[rgba(255,255,255,0.1)]"
                            )}
                        >
                            <config.icon className="w-3 h-3" />
                            {config.label}
                        </button>
                    ))}
                </div>
            )}

            {/* Events */}
            <div className="p-4">
                {filteredEvents.length === 0 ? (
                    <div className="flex flex-col items-center py-8 text-gray-500">
                        <Activity className="w-12 h-12 mb-3 opacity-[0.5]" />
                        <p className="text-sm">No events to display</p>
                        <p className="text-xs mt-1">Try adjusting your filters</p>
                    </div>
                ) : (
                    <div className="space-y-0">
                        {filteredEvents.map((event, idx) => (
                            <TimelineEventItem
                                key={event.id}
                                event={event}
                                isLast={idx === filteredEvents.length - 1}
                            />
                        ))}
                    </div>
                )}

                {/* Load More */}
                {hasMore && onLoadMore && (
                    <button
                        onClick={onLoadMore}
                        className="w-full mt-4 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                    >
                        Load More Events
                    </button>
                )}
            </div>
        </div>
    );
};

export default UnifiedTimeline;
