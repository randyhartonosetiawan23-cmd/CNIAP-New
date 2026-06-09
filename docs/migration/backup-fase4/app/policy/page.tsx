// [2026-05-14] Antigravity
// CHANGE  : Refactored PolicyPage for industrial-grade operational parity
// REASON  : Consistency with NAS and RADIUS identity modules
// IMPACT  : Policy Engine management interface UX
// REF     : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

// [2026-05-18] engineer@sistem.id
// CHANGE  : Standardized border radius from rounded-sm and rounded-none to rounded (4px level 2 rounding) in FeatureCard and TemplateCard.
// REASON  : Parity with NAS visual layout system.
// IMPACT  : Policy Engine landing elements styling.
// REF     : BORDER-RADIUS-HARMONIZATION-2

'use client';

import React, { useState, useCallback, useEffect } from "react";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { useToast } from "@/context/ToastContext";
import { policyApi, type PolicyRule, type PolicyStats } from "@/services/policy-api";
import { PolicyBuilderModal } from "@/components/features/policy/PolicyBuilderModal";
import { PolicyControlHeader } from "@/components/features/policy/PolicyControlHeader";
import { PolicyObservabilityGrid } from "@/components/features/policy/PolicyObservabilityGrid";
import { PolicyFilterPanel } from "@/components/features/policy/PolicyFilterPanel";
import { PolicyTable } from "@/components/features/policy/PolicyTable";
import { 
    Laptop, 
    Globe, 
    Warning as AlertTriangle,
    Add as IconPlus 
} from "@carbon/icons-react";
import { Button } from "@/components/ui/Button";

export default function PolicyPage() {
    const { showSuccess, showError } = useToast();

    const [policies, setPolicies] = useState<PolicyRule[]>([]);
    const [stats, setStats] = useState<PolicyStats>({
        total_rules: 0,
        active_rules: 0,
        total_hits: 0,
        ab_tests_running: 0,
        scopes_distribution: {},
    });
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [showDeployModal, setShowDeployModal] = useState(false);
    const [isBuilderOpen, setIsBuilderOpen] = useState(false);
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [editingRule, setEditingRule] = useState<PolicyRule | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [lastSyncTime, setLastSyncTime] = useState<Date | undefined>(undefined);
    const [query, setQuery] = useState("");
    const [filters, setFilters] = useState({
        scopes: [] as string[],
        effects: [] as string[],
        status: null as string | null
    });

    const fetchData = useCallback(async (options = { silent: false }) => {
        try {
            if (!options.silent) setIsLoading(true);
            else setIsRefreshing(true);

            const [rulesData, statsData] = await Promise.all([
                policyApi.getRules(),
                policyApi.getStats()
            ]);
            
            setPolicies(rulesData);
            setStats(statsData);
            setLastSyncTime(new Date());
        } catch (error) {
            console.error("Failed to fetch policy data:", error);
            showError("Engine Sync Failed", "Could not retrieve security rules from the registry.");
        } finally {
            setIsLoading(false);
            setIsRefreshing(false);
        }
    }, [showError]);

    useEffect(() => {
        const t = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(t);
    }, [fetchData]);

    const handleBuilderSubmit = async (data: Partial<PolicyRule>) => {
        setIsSubmitting(true);
        try {
            if (editingRule) {
                await policyApi.updateRule(editingRule.id, data);
                showSuccess("Policy Updated", "Rule modifications staged for deployment.");
            } else {
                await policyApi.createRule(data);
                showSuccess("Policy Created", "New security rule initialized in the registry.");
            }
            setIsBuilderOpen(false);
            void fetchData({ silent: true });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Registry rejection detected.";
            showError("Commit Failed", message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleConfirmDeploy = async () => {
        try {
            const res = await policyApi.deployRules();
            showSuccess("Deployment Synchronized", `${res.deployed_count} rules enforced across the RADIUS infrastructure.`);
            setShowDeployModal(false);
            void fetchData({ silent: true });
        } catch {
            showError("Orchestration Failed", "Could not propagate policy changes to enforcement points.");
        }
    };

    const openTemplate = (template: Partial<PolicyRule>) => {
        setEditingRule(template as PolicyRule);
        setIsBuilderOpen(true);
    };

    // Filter logic
    const filteredPolicies = policies.filter(p => {
        const matchesQuery = p.name.toLowerCase().includes(query.toLowerCase()) || 
                             p.slug.toLowerCase().includes(query.toLowerCase());
        const matchesScope = filters.scopes.length === 0 || filters.scopes.includes(p.scope);
        const matchesEffect = filters.effects.length === 0 || filters.effects.includes(p.effect);
        return matchesQuery && matchesScope && matchesEffect;
    });

    if (isLoading && policies.length === 0) {
        return (
            <div className="h-screen bg-[#09090b] flex flex-col items-center justify-center gap-4">
                <div className="w-10 h-10 border-2 border-zinc-800 border-t-zinc-200 rounded-full animate-spin" />
                <div className="flex flex-col items-center">
                    <span className="text-[11px] font-black uppercase tracking-[0.3em] text-zinc-400 animate-pulse">Initializing Policy Engine</span>
                    <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-tighter mt-1">Verifying security registry integrity...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans selection:bg-blue-500/30 flex flex-col gap-2 overflow-hidden">
            <PolicyControlHeader 
                query={query}
                onQueryChange={setQuery}
                onAdd={() => { setEditingRule(null); setIsBuilderOpen(true); }}
                onRefresh={() => fetchData({ silent: true })}
                onHistory={() => {}} // TODO: Implement history side panel
                onDeploy={() => setShowDeployModal(true)}
                onFilterToggle={() => setIsFilterPanelOpen(!isFilterPanelOpen)}
                isRefreshing={isRefreshing}
                isApiHealthy={true}
                lastSyncTime={lastSyncTime}
                activeFilterCount={filters.scopes.length + filters.effects.length}
            />

            <PolicyFilterPanel 
                isOpen={isFilterPanelOpen}
                onClose={() => setIsFilterPanelOpen(false)}
                filters={filters}
                onFiltersChange={setFilters}
            />

            <main className="flex-1 overflow-y-auto custom-scrollbar relative bg-[#0c0c0e]">
                <div className="flex flex-col min-h-full">
                    <section className="bg-[#0c0c0e]">
                        <PolicyObservabilityGrid 
                            stats={stats}
                            loading={isLoading}
                        />
                    </section>

                    {/* 2. Main Workspace */}
                    <div className="flex-1 flex flex-col mt-2">
                        <div className="flex flex-col bg-[#111113] shadow-xl shadow-black/40">
                            <div className="border-t border-zinc-800/30">
                                <PolicyTable 
                                    data={filteredPolicies}
                                    loading={isLoading}
                                    onEdit={(p) => { setEditingRule(p); setIsBuilderOpen(true); }}
                                    onRefresh={() => fetchData({ silent: true })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Features & Templates Section - Industrial Integration */}
                    <div className="p-8 border-t border-zinc-800/50 bg-[#09090b]">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
                            <FeatureCard 
                                icon={<Laptop size={18} className="text-emerald-500" />}
                                title="Device Classification"
                                description="Real-time MAC-OUI profiling for multi-platform infrastructure visibility."
                            />
                            <FeatureCard 
                                icon={<Globe size={18} className="text-blue-500" />}
                                title="Geo-Inference Engine"
                                description="ASN and proxy-aware threat detection via sub-millisecond GeoIP mapping."
                            />
                            <FeatureCard 
                                icon={<AlertTriangle size={18} className="text-amber-500" />}
                                title="Heuristic Risk Analysis"
                                description="Behavioral anomaly tracking for impossible travel and device-hopping detection."
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <TemplateCard 
                                title="Auto-Disconnect Logic"
                                description="Enforce simultaneous-use limits by automatically purging the oldest operational sessions."
                                onUse={() => openTemplate({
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
                                })}
                            />
                            <TemplateCard 
                                title="Dynamic Bandwidth Split"
                                description="Optimize traffic distribution by dynamically segmenting bandwidth across active identity sets."
                                onUse={() => openTemplate({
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
                                })}
                            />
                        </div>
                    </div>
                </div>
            </main>

            {/* Modals */}
            <PolicyBuilderModal 
                isOpen={isBuilderOpen}
                onClose={() => setIsBuilderOpen(false)}
                onSubmit={handleBuilderSubmit}
                initialData={editingRule}
                isSubmitting={isSubmitting}
            />

            <ConfirmActionModal
                isOpen={showDeployModal}
                onClose={() => setShowDeployModal(false)}
                onConfirm={handleConfirmDeploy}
                title="Synchronize Policy Engine"
                subtitle="Deploy staged security rules to all enforcement points across the production environment."
                severity="warning"
                actionLabel="Commit to Production"
                impact={{
                    scope: "Global Enforcement Domain",
                    affectedItems: stats.active_rules,
                    estimatedDuration: "Immediate propagation",
                }}
                affectedItems={[]}
                rollbackInfo={{
                    available: true,
                    method: "Instant rollback via history registry",
                    estimatedTime: "< 30s",
                }}
            />
        </div>
    );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
    return (
        <div className="p-5 bg-zinc-900/30 border border-zinc-800 hover:border-zinc-700 transition-all group rounded">
            <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-zinc-950 rounded border border-zinc-800 transition-colors group-hover:border-zinc-600">
                    {icon}
                </div>
                <h4 className="text-[11px] font-black uppercase tracking-widest text-zinc-100">{title}</h4>
            </div>
            <p className="text-[10px] leading-relaxed text-zinc-500 group-hover:text-zinc-400 transition-colors">
                {description}
            </p>
        </div>
    );
}

function TemplateCard({ title, description, onUse }: { title: string; description: string; onUse: () => void }) {
    return (
        <div className="p-5 bg-zinc-900/20 border border-zinc-800/80 rounded flex items-center justify-between gap-6 hover:bg-zinc-900/40 transition-colors">
            <div className="flex flex-col gap-1.5">
                <h4 className="text-[11px] font-black uppercase tracking-[0.15em] text-zinc-200">{title}</h4>
                <p className="text-[10px] text-zinc-500 max-w-sm">{description}</p>
            </div>
            <Button 
                size="sm"
                variant="outline"
                onClick={onUse}
                className="h-8 px-4 rounded border-zinc-700 hover:border-zinc-400 text-zinc-400 hover:text-zinc-100 transition-all active:scale-95 shrink-0"
            >
                <IconPlus size={14} className="mr-2" />
                <span className="text-[10px] font-black">Apply Template</span>
            </Button>
        </div>
    );
}
