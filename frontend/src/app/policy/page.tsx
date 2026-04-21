'use client';

import React, { useState } from "react";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Button } from "@/components/ui/Button";
import { EnhancedButton } from "@/components/ui/EnhancedButton";
import { Card } from "@/components/ui/Card";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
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
import { useToast } from "@/components/ui/Toast";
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
// import { useRouter } from "next/navigation"; // Removed unused

export default function PolicyPage() {
    const { success: toastSuccess, error: toastError } = useToast();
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
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchData]);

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
            toastError("Deploy Failed", "Could not prepare deployment.");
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
                    {p.hit_count.toLocaleString()}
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
            cell: (_p: PolicyRule) => (
                <div className="flex justify-end">
                    <button className="p-1 hover:bg-surface-highlight rounded transition-opacity" aria-label="View Policy Details">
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
                description={
                    <span className="flex items-center gap-2">
                        Zero Trust access control • {stats.active_rules} active rules • {stats.total_hits.toLocaleString()} hits today
                        <HealthBadge status={engineHealth} />
                    </span>
                }
                actions={
                    <div className="flex gap-2">
                        <EnhancedButton
                            variant="ghost"
                            size="sm"
                            onClick={fetchData}
                            isLoading={isLoading}
                        >
                            <RefreshCw className="h-4 w-4" />
                        </EnhancedButton>
                        <Button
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
                        </Button>

                        <Button
                            variant="secondary"
                            onClick={handlePreviewDeploy}
                            size="sm"
                        >
                            <AlertTriangle className="h-4 w-4 mr-2" /> Preview &amp; Deploy
                        </Button>

                        <Button variant="default" size="sm">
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
                    value={stats.total_hits.toLocaleString()}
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
                <Card className="p-4 border-dashed border-border group hover:border-primary/50 transition-colors">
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
