'use client';

import React, { useState } from "react";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { MetricCard } from "@/components/ui/MetricCard";
import { DataTable } from "@/components/ui/DataTable";
import type {
    PolicyEffect,
    PolicyScope,
    PolicyStatus
} from "@/components/ui/PolicyChip";
import { PolicyEffectBadge, PolicyStatusBadge } from "@/components/ui/PolicyChip";
import { Badge } from "@/components/ui/Badge";
import { HealthBadge } from "@/components/ui/SystemHealthIndicator";
import { useToast } from "@/context/ToastContext";
import type { PolicyRule, PolicyStats } from "@/services/policyApi";
import { policyApi } from "@/services/policyApi";
import {
    AlertTriangle,
    ChevronRight,
    Globe,
    History,
    Laptop,
    Plus,
    RefreshCw,
    Shield,
    Zap,
} from "lucide-react";
import { PolicyBuilderModal } from "@/components/features/policy/PolicyBuilderModal";

export default function PolicyPage() {
    const { showSuccess, showError } = useToast();
    // const router = useRouter(); // Removed unused variable

    const [policies, setPolicies] = useState<PolicyRule[]>([]);
    const [stats, setStats] = useState<PolicyStats>({
        total_rules: 0,
        active_rules: 0,
        total_hits: 0,
        ab_tests_running: 0,
        scopes_distribution: {},
    });
    const [isLoading, setIsLoading] = useState(true);
    const [showDeployModal, setShowDeployModal] = useState(false);
    const [isBuilderOpen, setIsBuilderOpen] = useState(false);
    const [editingRule, setEditingRule] = useState<PolicyRule | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [deployPreview, setDeployPreview] = useState<{
        added: string[];
        modified: string[];
        removed: string[];
    } | null>(null);

    const openTemplate = (template: Partial<PolicyRule>) => {
        setEditingRule(template as PolicyRule);
        setIsBuilderOpen(true);
    };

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
            showError("Failed to load policy data", "Please check your network connection");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    React.useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchData]);

    const handleBuilderSubmit = async (data: Partial<PolicyRule>) => {
        setIsSubmitting(true);
        try {
            if (editingRule) {
                await policyApi.updateRule(editingRule.id, data);
                showSuccess("Policy Updated", "Rule changes saved to draft registry.");
            } else {
                await policyApi.createRule(data);
                showSuccess("Policy Created", "New security rule added to draft registry.");
            }
            setIsBuilderOpen(false);
            void fetchData();
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Could not save policy rule.";
            showError("Submission Failed", message);
        } finally {
            setIsSubmitting(false);
        }
    };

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
    // NOTE: Backend has no /deploy/preview endpoint.
    // We show a confirmation modal directly instead.
    const handlePreviewDeploy = async () => {
        try {
            setIsLoading(true);
            // Show confirmation modal directly (no preview endpoint in backend)
            setShowDeployModal(true);
        } catch {
            showError("Deploy Failed", "Could not prepare deployment.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleConfirmDeploy = async () => {
        try {
            const res = await policyApi.deployRules();
            showSuccess("Deployment Complete", `Deployed ${res.deployed_count} rules to RADIUS.`);
            setShowDeployModal(false);
            setDeployPreview(null);
            fetchData(); // Refresh data
        } catch {
            showError("Deployment Failed", "Could not deploy policy rules.");
        }
    };

    // Define Columns for DataTable
    const columns = [
        {
            header: "Priority",
            accessorKey: "priority" as keyof PolicyRule,
            sortable: true,
            cell: (p: PolicyRule) => (
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface-highlight text-sm font-mono font-bold text-foreground">
                    {p.priority}
                </span>
            )
        },
        {
            header: "Policy Name",
            accessorKey: "name" as keyof PolicyRule,
            sortable: true,
            cell: (p: PolicyRule) => (
                <div>
                    <span className="font-medium text-foreground group-hover:text-primary transition-colors">
                        {p.name}
                    </span>
                    <p className="text-xs text-muted-foreground font-mono">{p.slug}</p>
                </div>
            )
        },
        {
            header: "Scope",
            accessorKey: "scope" as keyof PolicyRule,
            sortable: true,
            cell: (p: PolicyRule) => {
                const scope = mapScope(p.scope);
                const variant = scope === 'coa' ? 'warning' : scope === 'authorization' ? 'info' : scope === 'post_auth' ? 'default' : 'outline';
                return <Badge variant={variant}>{p.scope}</Badge>;
            }
        },
        {
            header: "Effect",
            accessorKey: "effect" as keyof PolicyRule,
            cell: (p: PolicyRule) => (
                <PolicyEffectBadge effect={mapEffect(p.effect)} size="sm" />
            )
        },
        {
            header: "Hits",
            accessorKey: "hit_count" as keyof PolicyRule,
            sortable: true,
            cell: (p: PolicyRule) => (
                <span className="font-mono text-sm text-foreground">
                    {p.hit_count?.toLocaleString() || 0}
                </span>
            )
        },
        {
            header: "Status",
            accessorKey: "is_active" as keyof PolicyRule,
            sortable: true,
            cell: (p: PolicyRule) => (
                <PolicyStatusBadge
                    status={mapStatus(p.is_active, p.ab_test_enabled)}
                    size="sm"
                />
            )
        },
        {
            header: "Actions",
            cell: (p: PolicyRule) => (
                <div className="flex justify-end">
                    <button 
                        onClick={() => {
                            setEditingRule(p);
                            setIsBuilderOpen(true);
                        }}
                        className="p-1 hover:bg-surface-highlight rounded transition-opacity" 
                        aria-label="Edit Policy"
                    >
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </button>
                </div>
            )
        }
    ];

    if (isLoading && policies.length === 0) {
        return (
            <div className="h-screen flex items-center justify-center space-y-4 flex-col">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <p className="text-sm text-muted-foreground animate-pulse">Initializing Policy Engine...</p>
            </div>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Policy Engine"
                subtitle={
                    <span className="flex items-center gap-2">
                        Zero Trust access control • {stats.active_rules} active rules • {stats.total_hits?.toLocaleString() || 0} hits today
                        <HealthBadge status={engineHealth} />
                    </span>
                }
                actions={
                    <div className="flex gap-2">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={fetchData}
                            isLoading={isLoading}
                        >
                            <RefreshCw className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="secondary"
                            onClick={async () => {
                                try {
                                    const hist = await policyApi.getHistory();
                                    showSuccess("History Fetched", `${hist.count} versions available`);
                                } catch {
                                    showError("Failed", "Could not fetch history");
                                }
                            }}
                            size="sm"
                        >
                            <History className="h-4 w-4 mr-2" /> History
                        </Button>

                        <Button
                            variant="secondary"
                            onClick={handlePreviewDeploy}
                            size="sm"
                        >
                            <AlertTriangle className="h-4 w-4 mr-2" /> Preview &amp; Deploy
                        </Button>

                        <Button 
                            variant="default" 
                            size="sm"
                            onClick={() => {
                                setEditingRule(null);
                                setIsBuilderOpen(true);
                            }}
                        >
                            <Plus className="h-4 w-4 mr-2" /> Create Policy
                        </Button>
                    </div>
                }
            />

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-4">
                <MetricCard
                    title="Audit &amp; Deploy"
                    value={stats.total_rules}
                    icon={<Shield className="h-5 w-5 text-primary" />}
                    trend={{ value: 0, isPositive: true, label: `${stats.active_rules} active` }}
                    className="bg-surface/50"
                />
                <MetricCard
                    title="Total Hits"
                    value={stats.total_hits?.toLocaleString() || 0}
                    icon={<Zap className="h-5 w-5 text-warning" />}
                    trend={{ value: 12, isPositive: true, label: "vs yesterday" }}
                    className="bg-surface/50"
                />
                <MetricCard
                    title="A/B Tests"
                    value={stats.ab_tests_running}
                    icon={<AlertTriangle className="h-5 w-5 text-info" />}
                    className="bg-surface/50"
                />
                <MetricCard
                    title="Coverage"
                    value={Object.keys(stats.scopes_distribution || {}).length || 4}
                    icon={<Globe className="h-5 w-5 text-success" />}
                    trend={{ value: 0, isPositive: true, label: "Scopes configured" }}
                    className="bg-surface/50"
                />
            </div>

            {/* Policies Table - State-First Design */}
            <DataTable
                title="Policy Rules"
                data={policies}
                columns={columns}
                loading={isLoading}
                enableSearch
                searchPlaceholder="Search policies by name, scope, or slug..."
                onRefresh={fetchData}
                emptyTitle="No Policies Found"
                emptyDescription="Get started by creating a new authorization policy."
                emptyIcon={<Shield className="w-8 h-8" />}
            />

            {/* Features Section */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card className="p-4 border-dashed border-border group hover:border-[rgba(6,182,212,0.5)] transition-colors">
                    <div className="flex items-center gap-3 mb-2">
                        <Laptop className="h-5 w-5 text-primary" />
                        <h4 className="font-semibold text-foreground">Device Classification</h4>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        200+ MAC vendor OUIs for mobile, desktop, IoT, network and gaming devices.
                    </p>
                </Card>

                <Card className="p-4 border-dashed border-border group hover:border-info/50 transition-colors">
                    <div className="flex items-center gap-3 mb-2">
                        <Globe className="h-5 w-5 text-info" />
                        <h4 className="font-semibold text-foreground">GeoIP Detection</h4>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Country, ASN, and VPN/proxy detection using MaxMind GeoLite2.
                    </p>
                </Card>

                <Card className="p-4 border-dashed border-border group hover:border-warning/50 transition-colors">
                    <div className="flex items-center gap-3 mb-2">
                        <AlertTriangle className="h-5 w-5 text-warning" />
                        <h4 className="font-semibold text-foreground">ML Risk Scoring</h4>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Behavioral anomaly detection: unusual hours, impossible travel, device hopping.
                    </p>
                </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <Card className="p-4 border-border/80">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h4 className="font-semibold text-foreground">Quick Template: Auto-Disconnect Oldest</h4>
                            <p className="text-sm text-muted-foreground">Saat sesi melebihi limit profile, putus sesi paling lama.</p>
                        </div>
                        <Button
                            size="sm"
                            onClick={() =>
                                openTemplate({
                                    name: "System: Auto-Disconnect Oldest Session",
                                    description: "Disconnect oldest session when simultaneous-use exceeded.",
                                    scope: "accounting",
                                    effect: "permit",
                                    priority: 10,
                                    is_active: true,
                                    conditions: {
                                        operator: "AND",
                                        rules: [
                                            { field: "Profile-Auto-Disconnect-Oldest", operator: "eq", value: "true" },
                                            { field: "Session-Count", operator: "gt", value: "{{Profile-Simultaneous-Use}}" },
                                        ],
                                    },
                                    actions: [{ type: "radius_coa_disconnect_oldest", limit: "{{Profile-Simultaneous-Use}}" }],
                                })
                            }
                        >
                            Use Template
                        </Button>
                    </div>
                </Card>
                <Card className="p-4 border-border/80">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h4 className="font-semibold text-foreground">Quick Template: Dynamic Bandwidth Split</h4>
                            <p className="text-sm text-muted-foreground">Bagi bandwidth otomatis berdasarkan jumlah device aktif.</p>
                        </div>
                        <Button
                            size="sm"
                            onClick={() =>
                                openTemplate({
                                    name: "System: Dynamic Bandwidth Splitting",
                                    description: "Dynamically split bandwidth among active sessions.",
                                    scope: "accounting",
                                    effect: "permit",
                                    priority: 20,
                                    is_active: true,
                                    conditions: {
                                        operator: "AND",
                                        rules: [
                                            { field: "Profile-Dynamic-Bandwidth-Split", operator: "eq", value: "true" },
                                            { field: "Session-Count", operator: "gt", value: "0" },
                                        ],
                                    },
                                    actions: [{ type: "bandwidth_limit_dynamic", profile_id: "{{Profile-Bandwidth-ID}}" }],
                                })
                            }
                        >
                            Use Template
                        </Button>
                    </div>
                </Card>
            </div>

            {/* Builder Modal */}
            <PolicyBuilderModal 
                isOpen={isBuilderOpen}
                onClose={() => setIsBuilderOpen(false)}
                onSubmit={handleBuilderSubmit}
                initialData={editingRule}
                isSubmitting={isSubmitting}
            />

            {/* Deploy Confirmation Modal */}
            <ConfirmActionModal
                isOpen={showDeployModal}
                onClose={() => {
                    setShowDeployModal(false);
                    setDeployPreview(null);
                }}
                onConfirm={handleConfirmDeploy}
                title="Deploy Policy Changes"
                subtitle="You are about to deploy policy changes to the RADIUS server. This will affect all future authentication and authorization decisions."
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
