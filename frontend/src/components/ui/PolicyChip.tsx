"use client";

/**
 * CNIAP Policy Chip Component
 * Represents a policy as a living object with full context
 *
 * Features:
 * - Version info
 * - Status indicator
 * - Hit count
 * - Last evaluation
 * - Effect indicator (permit/deny)
 */

import { cn } from "@/lib/utils";
import {
    Activity,
    AlertTriangle,
    Ban,
    ChevronRight,
    Clock,
    FlaskConical,
    GitBranch,
    History,
    Pause,
    Play,
    Shield,
    ShieldCheck,
    ShieldOff,
    Zap
} from "lucide-react";
import React from "react";

// =============================================================================
// TYPES
// =============================================================================

export type PolicyStatus = "active" | "inactive" | "testing" | "deprecated" | "draft";
export type PolicyEffect = "permit" | "deny" | "drop" | "rate-limit" | "redirect";
export type PolicyScope = "authorization" | "post_auth" | "accounting" | "coa" | "global";

interface PolicyData {
    id: string;
    name: string;
    slug: string;
    version: number;
    status: PolicyStatus;
    effect: PolicyEffect;
    scope: PolicyScope;
    priority: number;
    hitCount: number;
    lastEvaluated?: string;
    lastEnforced?: string;
    affectedUsers?: number;
    affectedDevices?: number;
    abTestId?: string;
}

// =============================================================================
// CONFIGURATION
// =============================================================================

const statusConfig: Record<PolicyStatus, {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    borderColor: string;
}> = {
    active: {
        label: "Active",
        icon: Play,
        color: "text-emerald-400",
        bgColor: "bg-[rgba(16,185,129,0.1)]",
        borderColor: "border-[rgba(16,185,129,0.3)]",
    },
    inactive: {
        label: "Inactive",
        icon: Pause,
        color: "text-gray-400",
        bgColor: "bg-[rgba(107,114,128,0.1)]",
        borderColor: "border-[rgba(107,114,128,0.3)]",
    },
    testing: {
        label: "A/B Testing",
        icon: FlaskConical,
        color: "text-purple-400",
        bgColor: "bg-purple-500/10",
        borderColor: "border-purple-500/30",
    },
    deprecated: {
        label: "Deprecated",
        icon: AlertTriangle,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
    },
    draft: {
        label: "Draft",
        icon: GitBranch,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
    },
};

const effectConfig: Record<PolicyEffect, {
    label: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
}> = {
    permit: {
        label: "Permit",
        icon: ShieldCheck,
        color: "text-emerald-400",
        bgColor: "bg-[rgba(16,185,129,0.1)]",
    },
    deny: {
        label: "Deny",
        icon: ShieldOff,
        color: "text-red-400",
        bgColor: "bg-red-500/10",
    },
    drop: {
        label: "Drop",
        icon: Ban,
        color: "text-red-500",
        bgColor: "bg-red-500/15",
    },
    "rate-limit": {
        label: "Rate Limit",
        icon: Activity,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
    },
    redirect: {
        label: "Redirect",
        icon: Zap,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
    },
};

const scopeConfig: Record<PolicyScope, { label: string; color: string }> = {
    authorization: { label: "Authorization", color: "text-cyan-400" },
    post_auth: { label: "Post-Auth", color: "text-indigo-400" },
    accounting: { label: "Accounting", color: "text-violet-400" },
    coa: { label: "CoA", color: "text-orange-400" },
    global: { label: "Global", color: "text-gray-400" },
};

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface PolicyEffectBadgeProps {
    effect: PolicyEffect;
    size?: "sm" | "md";
}

export const PolicyEffectBadge: React.FC<PolicyEffectBadgeProps> = ({ effect, size = "sm" }) => {
    const config = effectConfig[effect];
    const Icon = config.icon;

    return (
        <div
            className={cn(
                "inline-flex items-center gap-1 rounded font-semibold uppercase tracking-wide",
                config.bgColor,
                size === "sm" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs"
            )}
        >
            <Icon className={cn(config.color, size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5")} />
            <span className={config.color}>{config.label}</span>
        </div>
    );
};

interface PolicyStatusBadgeProps {
    status: PolicyStatus;
    size?: "sm" | "md";
}

export const PolicyStatusBadge: React.FC<PolicyStatusBadgeProps> = ({ status, size = "sm" }) => {
    const config = statusConfig[status];
    const Icon = config.icon;

    return (
        <div
            className={cn(
                "inline-flex items-center gap-1 rounded-full border font-medium",
                config.bgColor,
                config.borderColor,
                size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"
            )}
        >
            <Icon className={cn(config.color, size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5")} />
            <span className={config.color}>{config.label}</span>
        </div>
    );
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

interface PolicyChipProps {
    policy: PolicyData;
    variant?: "compact" | "detailed" | "card";
    onClick?: () => void;
    onView?: () => void;
    className?: string;
}

export const PolicyChip: React.FC<PolicyChipProps> = ({
    policy,
    variant = "detailed",
    onClick,
    onView: _onView,
    className,
}) => {
    const _statusConf = statusConfig[policy.status];
    const effectConf = effectConfig[policy.effect];
    const scopeConf = scopeConfig[policy.scope];

    if (variant === "compact") {
        return (
            <div
                className={cn(
                    "inline-flex items-center gap-2 px-2 py-1 rounded-lg border cursor-pointer transition-all",
                    "hover:bg-[rgba(255,255,255,0.03)] border-[rgba(255,255,255,0.1)]",
                    className
                )}
                onClick={onClick}
            >
                <Shield className={cn("w-3.5 h-3.5", effectConf.color)} />
                <span className="text-sm font-mono text-white">{policy.name}</span>
                <PolicyStatusBadge status={policy.status} size="sm" />
            </div>
        );
    }

    if (variant === "card") {
        return (
            <div
                className={cn(
                    "group p-4 rounded-xl border transition-all cursor-pointer",
                    "hover:bg-[rgba(255,255,255,0.02)] border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]",
                    className
                )}
                onClick={onClick}
            >
                {/* Header */}
                <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <div className={cn("p-2 rounded-lg", effectConf.bgColor)}>
                            <Shield className={cn("w-5 h-5", effectConf.color)} />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-white">{policy.name}</h4>
                            <p className="text-xs text-gray-500 font-mono">{policy.slug}</p>
                        </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                {/* Status Row */}
                <div className="flex items-center gap-2 mb-3">
                    <PolicyStatusBadge status={policy.status} />
                    <PolicyEffectBadge effect={policy.effect} />
                    <span className={cn("text-xs font-medium", scopeConf.color)}>
                        {scopeConf.label}
                    </span>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[rgba(255,255,255,0.05)]">
                    <div className="text-center">
                        <p className="text-lg font-bold text-white">{policy.hitCount.toLocaleString()}</p>
                        <p className="text-[10px] uppercase text-gray-500 tracking-wide">Hits</p>
                    </div>
                    <div className="text-center">
                        <p className="text-lg font-bold text-white">{policy.affectedUsers?.toLocaleString() || "-"}</p>
                        <p className="text-[10px] uppercase text-gray-500 tracking-wide">Users</p>
                    </div>
                    <div className="text-center">
                        <p className="text-lg font-bold text-white">v{policy.version}</p>
                        <p className="text-[10px] uppercase text-gray-500 tracking-wide">Version</p>
                    </div>
                </div>

                {/* Last Activity */}
                {policy.lastEvaluated && (
                    <div className="flex items-center gap-1.5 mt-3 pt-2 text-[10px] text-gray-500">
                        <Clock className="w-3 h-3" />
                        <span>Last evaluated: {new Date(policy.lastEvaluated).toLocaleString()}</span>
                    </div>
                )}
            </div>
        );
    }

    // Detailed variant (default)
    return (
        <div
            className={cn(
                "group flex items-center justify-between p-3 rounded-lg border transition-all cursor-pointer",
                "hover:bg-[rgba(255,255,255,0.02)] border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]",
                className
            )}
            onClick={onClick}
        >
            <div className="flex items-center gap-3">
                <div className={cn("p-2 rounded-lg", effectConf.bgColor)}>
                    <Shield className={cn("w-4 h-4", effectConf.color)} />
                </div>
                <div>
                    <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-white">{policy.name}</h4>
                        <span className="text-xs text-gray-500 font-mono">v{policy.version}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                        <PolicyStatusBadge status={policy.status} size="sm" />
                        <PolicyEffectBadge effect={policy.effect} size="sm" />
                        <span className={cn("text-[10px] font-medium uppercase tracking-wide", scopeConf.color)}>
                            {scopeConf.label}
                        </span>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-4">
                {/* Hit Count */}
                <div className="text-right">
                    <p className="text-sm font-bold text-white font-mono">{policy.hitCount.toLocaleString()}</p>
                    <p className="text-[10px] text-gray-500">hits</p>
                </div>

                {/* Last Evaluated */}
                {policy.lastEvaluated && (
                    <div className="hidden md:flex items-center gap-1.5 text-xs text-gray-500">
                        <History className="w-3.5 h-3.5" />
                        <span>{new Date(policy.lastEvaluated).toLocaleDateString()}</span>
                    </div>
                )}

                <ChevronRight className="w-4 h-4 text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
        </div>
    );
};

export default PolicyChip;
