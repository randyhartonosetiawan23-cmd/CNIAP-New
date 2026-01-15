'use client';

import React, { useState } from "react";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { GlassButton } from "@/components/ui/GlassButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { PremiumInput } from "@/components/ui/PremiumInput";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import type {
    PolicyEffect,
    PolicyScope,
    PolicyStatus
} from "@/components/ui/PolicyChip";
import { PolicyEffectBadge, PolicyStatusBadge } from "@/components/ui/PolicyChip";
import { HealthBadge } from "@/components/ui/SystemHealthIndicator";
import { useToast } from "@/components/ui/Toast";
import type { PolicyRule, PolicyStats } from "@/services/policyApi";
import { policyApi } from "@/services/policyApi";
import {
    AlertTriangle,
    ChevronRight,
    Clock,
    Globe,
    History,
    Laptop,
    Plus,
    RefreshCw,
    Search,
    Shield,
    Zap
} from "lucide-react";

export default function PolicyPage() {
    const { success: toastSuccess, error: toastError } = useToast();

    const [policies, setPolicies] = useState<PolicyRule[]>([]);
    const [stats, setStats] = useState<PolicyStats>({
        total_rules: 0,
        active_rules: 0,
        total_hits: 0,
        ab_tests_running: 0,
        scopes_distribution: {},
    });
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [showDeployModal, setShowDeployModal] = useState(false);
    const [deployPreview, setDeployPreview] = useState<{
        added: string[];
        modified: string[];
        removed: string[];
    } | null>(null);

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
        return (
            <div className="h-screen flex items-center justify-center space-y-4 flex-col">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-sm text-muted-foreground animate-pulse">Initializing Policy Engine...</p>
            </div>
        );
    }

    // Filter policies based on search
    const filteredPolicies = policies.filter((p) =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.scope.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Convert API types to PolicyChip types
    const mapStatus = (isActive: boolean, abTest: boolean): PolicyStatus => {
        if (abTest) return "testing";
        return isActive ? "active" : "inactive";
    };

    const mapEffect = (effect: string): PolicyEffect => {
        if (effect === "permit" || effect === "deny" || effect === "drop" || effect === "rate-limit" || effect === "redirect") {
            return effect;
        }
        return "permit";
    };

    const mapScope = (scope: string): PolicyScope => {
        if (scope === "authorization" || scope === "post_auth" || scope === "accounting" || scope === "coa" || scope === "global") {
            return scope;
        }
        return "authorization";
    };

    // Calculate overall policy engine health
    const engineHealth = stats.active_rules > 0 ? "operational" : "degraded";

    // Handle preview & deploy flow
    const handlePreviewDeploy = async () => {
        try {
            setIsLoading(true);
            const preview = await policyApi.previewDeployment();
            if (preview.status === "no_changes") {
                toastSuccess("No Changes", "Policies match the last deployment.");
            } else {
                setDeployPreview(preview.diff);
                setShowDeployModal(true);
            }
        } catch {
            toastError("Preview Failed", "Could not calculate diff.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleConfirmDeploy = async () => {
        try {
            const res = await policyApi.deployRules();
            toastSuccess("Deployment Complete", `Deployed ${res.deployed_count} rules to RADIUS.`);
            setShowDeployModal(false);
            setDeployPreview(null);
            fetchData(); // Refresh data
        } catch {
            toastError("Deployment Failed", "Could not deploy policy rules.");
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Policy Engine"
                description={
                    <span className="flex items-center gap-2">
                        Zero Trust access control • {stats.active_rules} active rules • {stats.total_hits.toLocaleString()} hits today
                        <HealthBadge status={engineHealth} />
                    </span>
                }
                actions={
                    <div className="flex gap-2">
                        <GlassButton
                            variant="ghost"
                            size="sm"
                            onClick={fetchData}
                            isLoading={isLoading}
                        >
                            <RefreshCw className="h-4 w-4" />
                        </GlassButton>
                        <GlassButton
                            variant="secondary"
                            onClick={async () => {
                                try {
                                    const hist = await policyApi.getHistory();
                                    toastSuccess("History Fetched", `${hist.count} versions available`);
                                } catch {
                                    toastError("Failed", "Could not fetch history");
                                }
                            }}
                            size="sm"
                        >
                            <History className="h-4 w-4 mr-2" /> History
                        </GlassButton>

                        <GlassButton
                            variant="secondary"
                            onClick={handlePreviewDeploy}
                            size="sm"
                        >
                            <AlertTriangle className="h-4 w-4 mr-2" /> Preview &amp; Deploy
                        </GlassButton>

                        <GlassButton variant="primary" size="sm">
                            <Plus className="h-4 w-4 mr-2" /> Create Policy
                        </GlassButton>
                    </div>
                }
            />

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
                    <PremiumInput
                        placeholder="Search policies..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        icon={<Search className="h-4 w-4" />}
                    />
                </div>
                <GlassButton variant="secondary" size="sm">All Scopes</GlassButton>
                <GlassButton variant="secondary" size="sm">Active Only</GlassButton>
            </div>

            {/* Policies Table - State-First Design */}
            <GlassCard className="overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-semibold text-foreground">Policy Rules</h3>
                        <p className="text-sm text-muted-foreground">
                            {filteredPolicies.length} rules • {filteredPolicies.filter((p) => p.is_active).length} active
                        </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Last sync: just now</span>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-white/10 bg-white/5">
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Priority</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase">Policy</th>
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
                                    className="border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors group"
                                >
                                    <td className="px-4 py-3">
                                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/5 text-sm font-mono font-bold text-foreground">
                                            {policy.priority}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div>
                                            <span className="font-medium text-foreground group-hover:text-primary transition-colors">
                                                {policy.name}
                                            </span>
                                            <p className="text-xs text-muted-foreground font-mono">{policy.slug}</p>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={`text-xs font-medium uppercase tracking-wide ${mapScope(policy.scope) === "coa" ? "text-orange-400" :
                                            mapScope(policy.scope) === "authorization" ? "text-cyan-400" :
                                                mapScope(policy.scope) === "post_auth" ? "text-indigo-400" :
                                                    "text-gray-400"
                                            }`}>
                                            {policy.scope}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <PolicyEffectBadge effect={mapEffect(policy.effect)} size="sm" />
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <span className="font-mono text-sm text-foreground">
                                            {policy.hit_count.toLocaleString()}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <PolicyStatusBadge
                                            status={mapStatus(policy.is_active, policy.ab_test_enabled)}
                                            size="sm"
                                        />
                                    </td>
                                    <td className="px-4 py-3">
                                        <button className="p-1 hover:bg-white/10 rounded opacity-0 group-hover:opacity-100 transition-opacity" aria-label="View Policy Details">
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

            {/* Deploy Confirmation Modal */}
            <ConfirmActionModal
                isOpen={showDeployModal}
                onClose={() => {
                    setShowDeployModal(false);
                    setDeployPreview(null);
                }}
                onConfirm={handleConfirmDeploy}
                title="Deploy Policy Changes"
                description="You are about to deploy policy changes to the RADIUS server. This will affect all future authentication and authorization decisions."
                severity="warning"
                actionLabel="Deploy to Production"
                impact={{
                    scope: "All RADIUS authentications",
                    affectedItems: stats.active_rules,
                    estimatedDuration: "Immediate",
                }}
                affectedItems={[
                    ...(deployPreview?.added.map((name) => ({
                        id: name,
                        name: name,
                        type: "policy" as const,
                        impact: "Added" as const,
                    })) || []),
                    ...(deployPreview?.modified.map((name) => ({
                        id: name,
                        name: name,
                        type: "policy" as const,
                        impact: "Modified" as const,
                    })) || []),
                    ...(deployPreview?.removed.map((name) => ({
                        id: name,
                        name: name,
                        type: "policy" as const,
                        impact: "Removed" as const,
                    })) || []),
                ]}
                rollbackInfo={{
                    available: true,
                    method: "Automatic rollback available via History",
                    estimatedTime: "< 1 minute",
                }}
            />
        </PageContainer>
    );
}
