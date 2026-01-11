/* eslint-disable no-console */
"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { GlassCard } from "@/components/ui/GlassCard";
import {
    Shield,
    Plus,
    Search,
    ChevronRight,
    Globe,
    Laptop,
    AlertTriangle,
    Zap,
    Clock,
    CheckCircle,
    XCircle
} from "lucide-react";
import { Input } from "@/components/ui/input";
import type { PolicyRule, PolicyStats } from "@/services/policyApi";
import { policyApi } from "@/services/policyApi";
import { useToast } from "@/components/ui/Toast";

// Types moved to service file


export default function PolicyPage() {
    const { success: toastSuccess, error: toastError } = useToast();

    // ... (existing code)
    const [policies, setPolicies] = useState<PolicyRule[]>([]);
    const [stats, setStats] = useState<PolicyStats>({
        total_rules: 0,
        active_rules: 0,
        total_hits: 0,
        ab_tests_running: 0,
        scopes_distribution: {}
    });
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");

    const fetchData = React.useCallback(async () => {
        try {
            setIsLoading(true);
            const [rulesData, statsData] = await Promise.all([
                policyApi.getRules(),
                policyApi.getStats()
            ]);
            setPolicies(rulesData);
            setStats(statsData);
        } catch (error) {
            console.error("Failed to fetch policy data:", error);
            toastError("Failed to load policy data", "Please check your network connection");
        } finally {
            setIsLoading(false);
        }
    }, [toastError]);

    React.useEffect(() => {
        fetchData();
    }, [fetchData]);

    if (isLoading) {
        return <div className="p-6 text-white">Loading policy engine...</div>;
    }

    // Filter policies based on search
    const filteredPolicies = policies.filter(p =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.scope.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getScopeColor = (scope: string) => {
        switch (scope) {
            case "authorization": return "default";
            case "post_auth": return "info";
            case "accounting": return "muted";
            case "coa": return "destructive";
            default: return "muted";
        }
    };

    const getEffectColor = (effect: string) => {
        switch (effect) {
            case "permit": return "success";
            case "deny": return "destructive";
            case "drop": return "destructive";
            default: return "muted";
        }
    };

    return (
        <div className="flex-1 space-y-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-foreground">Policy Engine</h1>
                    <p className="text-muted-foreground">
                        Zero Trust access control policies with dynamic evaluation
                    </p>
                </div>
                <div className="flex gap-2">
                    <EnhancedButton
                        variant="secondary"
                        leftIcon={<Clock className="h-4 w-4" />}
                        onClick={async () => {
                            // Quick MVP: Just log history for now, ideal would be a modal
                            try {
                                const hist = await policyApi.getHistory();
                                console.log("History:", hist);
                                toastSuccess("History Fetched", "Check console for details (MVP)");
                            } catch { toastError("Failed", "Could not fetch history"); }
                        }}
                    >
                        History
                    </EnhancedButton>

                    <EnhancedButton
                        variant="secondary"
                        leftIcon={<AlertTriangle className="h-4 w-4" />}
                        onClick={async () => {
                            // Preview Logic
                            try {
                                setIsLoading(true);
                                const preview = await policyApi.previewDeployment();
                                if (preview.status === "no_changes") {
                                    toastSuccess("No Changes", "Policies match the last deployment.");
                                } else {
                                    const added = preview.diff.added.length;
                                    const mod = preview.diff.modified.length;
                                    const rm = preview.diff.removed.length;
                                    if (confirm(`Preview Changes:\nAdded: ${added}\nModified: ${mod}\nRemoved: ${rm}\n\nProceed to Deploy?`)) {
                                        const res = await policyApi.deployRules();
                                        toastSuccess("Deployment Started", `Deployed ${res.deployed_count} rules.`);
                                    }
                                }
                            } catch {
                                toastError("Preview Failed", "Could not calculate diff.");
                            } finally {
                                setIsLoading(false);
                            }
                        }}
                    >
                        Diff &amp; Deploy
                    </EnhancedButton>

                    <EnhancedButton variant="primary" leftIcon={<Plus className="h-4 w-4" />}>
                        Create Policy
                    </EnhancedButton>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-4">
                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Audit &amp; Deploy</span>
                        <Shield className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.total_rules}</div>
                    <p className="text-xs text-muted-foreground">{stats.active_rules} active</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Total Hits</span>
                        <Zap className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.total_hits.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground">Policy matches today</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">A/B Tests</span>
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">{stats.ab_tests_running}</div>
                    <p className="text-xs text-muted-foreground">Running experiments</p>
                </GlassCard>

                <GlassCard className="p-4">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Coverage</span>
                        <Globe className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="text-2xl font-bold text-foreground">4</div>
                    <p className="text-xs text-muted-foreground">Scopes configured</p>
                </GlassCard>
            </div>

            {/* Search */}
            <div className="flex items-center gap-4">
                <div className="flex-1 max-w-sm">
                    <Input
                        placeholder="Search policies..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        leftIcon={<Search className="h-4 w-4" />}
                        containerClassName="space-y-0"
                    />
                </div>
                <EnhancedButton variant="secondary" size="sm">All Scopes</EnhancedButton>
                <EnhancedButton variant="secondary" size="sm">Active Only</EnhancedButton>
            </div>

            {/* Policies Table */}
            <GlassCard className="overflow-hidden">
                <div className="p-4 border-b border-white/10">
                    <h3 className="text-lg font-semibold text-foreground">Policy Rules</h3>
                    <p className="text-sm text-muted-foreground">Manage access control rules evaluated during RADIUS authentication</p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-white/10 bg-white/5">
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Priority</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Name</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Scope</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Effect</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground uppercase">Hits</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Status</th>
                                <th className="px-4 py-3 w-12"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPolicies.map((policy) => (
                                <tr
                                    key={policy.id}
                                    className="border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors"
                                >
                                    <td className="px-4 py-3">
                                        <Badge variant="muted">{policy.priority}</Badge>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div>
                                            <span className="font-medium text-foreground">{policy.name}</span>
                                            <p className="text-sm text-muted-foreground">{policy.slug}</p>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <Badge variant={getScopeColor(policy.scope) as "default" | "success" | "warning" | "destructive" | "info" | "muted"}>
                                            {policy.scope}
                                        </Badge>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-1.5">
                                            {policy.effect === "permit" ? (
                                                <CheckCircle className="h-3.5 w-3.5 text-green-400" />
                                            ) : (
                                                <XCircle className="h-3.5 w-3.5 text-red-400" />
                                            )}
                                            <Badge variant={getEffectColor(policy.effect) as "default" | "success" | "warning" | "destructive" | "info" | "muted"}>
                                                {policy.effect}
                                            </Badge>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono text-foreground">
                                        {policy.hit_count.toLocaleString()}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            {policy.is_active ? (
                                                <Badge variant="success">Active</Badge>
                                            ) : (
                                                <Badge variant="muted">Inactive</Badge>
                                            )}
                                            {policy.ab_test_enabled && (
                                                <Badge variant="warning">A/B {policy.ab_test_percentage}%</Badge>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <button className="p-1 hover:bg-white/10 rounded" aria-label="View Policy Details">
                                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </GlassCard>

            {/* Features Section */}
            <div className="grid gap-4 md:grid-cols-3">
                <GlassCard className="p-4 border-dashed border-white/20">
                    <div className="flex items-center gap-3 mb-2">
                        <Laptop className="h-5 w-5 text-indigo-400" />
                        <h4 className="font-semibold text-foreground">Device Classification</h4>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        200+ MAC vendor OUIs for mobile, desktop, IoT, network and gaming devices.
                    </p>
                </GlassCard>

                <GlassCard className="p-4 border-dashed border-white/20">
                    <div className="flex items-center gap-3 mb-2">
                        <Globe className="h-5 w-5 text-blue-400" />
                        <h4 className="font-semibold text-foreground">GeoIP Detection</h4>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Country, ASN, and VPN/proxy detection using MaxMind GeoLite2.
                    </p>
                </GlassCard>

                <GlassCard className="p-4 border-dashed border-white/20">
                    <div className="flex items-center gap-3 mb-2">
                        <AlertTriangle className="h-5 w-5 text-yellow-400" />
                        <h4 className="font-semibold text-foreground">ML Risk Scoring</h4>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Behavioral anomaly detection: unusual hours, impossible travel, device hopping.
                    </p>
                </GlassCard>
            </div>
        </div >
    );
}
