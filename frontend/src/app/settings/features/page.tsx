"use client";

import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { featureApi } from "@/services/feature-api";
import type { FeatureFlag } from "@/services/feature-api";
import { AlertCircle, Check, Lock, Settings, ToggleLeft, ToggleRight, Zap } from "lucide-react";
import { useEffect, useState } from "react";

// ============================================================================
// CATEGORY ICONS & COLORS
// ============================================================================

const categoryConfig: Record<string, { icon: React.ReactNode; color: string; label: string; description?: string }> = {
    core: {
        icon: <Lock className="w-4 h-4" />,
        color: "text-red-400",
        label: "Core (Cannot Disable)",
        description: "Essential system features required for operation"
    },
    analytics: {
        icon: <Zap className="w-4 h-4" />,
        color: "text-purple-400",
        label: "Analytics & ML",
        description: "Traffic analysis, predictions, and machine learning features"
    },
    collectors: {
        icon: <Settings className="w-4 h-4" />,
        color: "text-cyan-400",
        label: "Data Collectors",
        description: "Network flow and DNS log collection services"
    },
    security: {
        icon: <AlertCircle className="w-4 h-4" />,
        color: "text-yellow-400",
        label: "Security Settings",
        description: "Encryption and access control features"
    },
    billing: {
        icon: <Check className="w-4 h-4" />,
        color: "text-green-400",
        label: "Billing & Vouchers",
        description: "Payment and voucher management"
    },
    integration: {
        icon: <Settings className="w-4 h-4" />,
        color: "text-blue-400",
        label: "Integrations",
        description: "External service connections"
    },
    policy: {
        icon: <Settings className="w-4 h-4" />,
        color: "text-orange-400",
        label: "Policy Engine",
        description: "Dynamic access policies and rules"
    },
    reporting: {
        icon: <Settings className="w-4 h-4" />,
        color: "text-pink-400",
        label: "Reporting",
        description: "PDF and Excel export capabilities"
    },
    automation: {
        icon: <Settings className="w-4 h-4" />,
        color: "text-teal-400",
        label: "Automation",
        description: "Device configuration automation"
    },
    topology: {
        icon: <Settings className="w-4 h-4" />,
        color: "text-indigo-400",
        label: "Topology",
        description: "Network visualization features"
    },
};

// ============================================================================
// COMPONENTS
// ============================================================================

function FeatureToggle({
    feature,
    onToggle,
    disabled,
}: {
    feature: FeatureFlag;
    onToggle: (name: string, enabled: boolean) => void;
    disabled?: boolean;
}) {
    const [loading, setLoading] = useState(false);

    const handleToggle = async () => {
        if (feature.is_core || disabled) return;
        setLoading(true);
        try {
            await onToggle(feature.name, !feature.is_enabled);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.05)] transition-colors">
            <div className="flex-1">
                <div className="flex items-center gap-2">
                    <span className="font-medium text-white">{feature.display_name}</span>
                    {feature.is_core && (
                        <span className="text-xs px-2 py-0.5 bg-red-500/20 text-red-400 rounded-full">
                            Core
                        </span>
                    )}
                </div>
                <p className="text-sm text-[rgba(255,255,255,0.6)] mt-1">{feature.description}</p>
            </div>
            <button
                onClick={handleToggle}
                disabled={feature.is_core || loading || disabled}
                className={`ml-4 transition-all duration-200 ${feature.is_core
                    ? "text-[rgba(255,255,255,0.3)] cursor-not-allowed"
                    : feature.is_enabled
                        ? "text-green-400 hover:text-green-300"
                        : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.6)]"
                    }`}
            >
                {loading ? (
                    <div className="w-8 h-8 animate-spin rounded-full border-2 border-[rgba(255,255,255,0.2)] border-t-[rgba(255,255,255,0.6)]" />
                ) : feature.is_enabled ? (
                    <ToggleRight className="w-8 h-8" />
                ) : (
                    <ToggleLeft className="w-8 h-8" />
                )}
            </button>
        </div>
    );
}

// ============================================================================
// PAGE
// ============================================================================

export default function FeaturesPage() {
    const { user } = useAuth();
    const [features, setFeatures] = useState<Record<string, FeatureFlag[]>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const isSuperAdmin = user?.is_superuser || user?.role_name === "super_admin" || user?.role_name === "Super Administrator";

    const loadFeatures = async () => {
        try {
            setLoading(true);
            const grouped = await featureApi.getByCategory();
            setFeatures(grouped);
            setError(null);
        } catch (err) {
            setError("Failed to load features. Please try again.");
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void loadFeatures();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, []);

    const handleToggle = async (name: string, enabled: boolean) => {
        try {
            await featureApi.toggle(name, enabled);
            setSuccessMessage(`Feature "${name}" ${enabled ? "enabled" : "disabled"}`);
            await loadFeatures(); // Refresh
            setTimeout(() => setSuccessMessage(null), 3000);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : "Failed to toggle feature");
            setTimeout(() => setError(null), 5000);
        }
    };

    const handleSeed = async () => {
        try {
            const result = await featureApi.seed();
            setSuccessMessage(`Seeded features: ${result.created} created, ${result.existing} existing`);
            await loadFeatures();
            setTimeout(() => setSuccessMessage(null), 3000);
        } catch {
            setError("Failed to seed features");
        }
    };

    if (loading) {
        return (
            <div className="p-6 flex items-center justify-center min-h-100">
                <div className="w-10 h-10 animate-spin rounded-full border-4 border-[rgba(255,255,255,0.2)] border-t-indigo-500" />
            </div>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Feature Toggles"
                subtitle="Enable or disable optional features. Core features cannot be disabled."
                icon={Zap}
                breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Features' }]}
                actions={
                    isSuperAdmin ? (
                        <button
                            onClick={handleSeed}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors text-sm"
                        >
                            Seed Features
                        </button>
                    ) : undefined
                }
            />

            {/* Messages */}
            {error && (
                <div className="p-4 bg-red-500/20 border border-red-500/50 rounded-lg flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-red-400" />
                    <span className="text-red-200">{error}</span>
                </div>
            )}
            {successMessage && (
                <div className="p-4 bg-green-500/20 border border-green-500/50 rounded-lg flex items-center gap-3">
                    <Check className="w-5 h-5 text-green-400" />
                    <span className="text-green-200">{successMessage}</span>
                </div>
            )}

            {/* Permission Warning */}
            {!isSuperAdmin && (
                <div className="p-4 bg-yellow-500/20 border border-yellow-500/50 rounded-lg flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-yellow-400" />
                    <span className="text-yellow-200">
                        Only Super Administrators can modify feature toggles.
                    </span>
                </div>
            )}

            {/* Feature Categories */}
            {Object.entries(features).map(([category, categoryFeatures]) => {
                const config = categoryConfig[category] || {
                    icon: <Settings className="w-4 h-4" />,
                    color: "text-[rgba(255,255,255,0.6)]",
                    label: category,
                };

                return (
                    <Card key={category} className="overflow-hidden">
                        <div className={`px-6 py-4 border-b border-[rgba(255,255,255,0.1)] flex items-center gap-3`}>
                            <span className={config.color}>{config.icon}</span>
                            <h2 className="text-lg font-semibold text-white">{config.label}</h2>
                            <span className="text-[rgba(255,255,255,0.4)] text-sm">({categoryFeatures.length})</span>
                        </div>
                        <div>
                            {categoryFeatures.map((feature) => (
                                <FeatureToggle
                                    key={feature.name}
                                    feature={feature}
                                    onToggle={handleToggle}
                                    disabled={!isSuperAdmin}
                                />
                            ))}
                        </div>
                    </Card>
                );
            })}

            {/* Empty State */}
            {Object.keys(features).length === 0 && (
                <Card className="p-8 text-center">
                    <Settings className="w-12 h-12 text-[rgba(255,255,255,0.3)] mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-white">No Features Found</h3>
                    <p className="text-[rgba(255,255,255,0.6)] mt-2">
                        Click &quot;Seed Features&quot; to initialize the feature registry.
                    </p>
                </Card>
            )}
        </PageContainer>
    );
}
