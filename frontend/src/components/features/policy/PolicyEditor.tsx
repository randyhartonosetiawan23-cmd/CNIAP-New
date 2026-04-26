"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Tabs, TabPanel, useTabs } from "@/components/ui/Tabs";
import {
    ArrowLeft,
    Save,
    Play,
    Beaker,
    Shield,
    Zap,
    Clock,
    CheckCircle,
    XCircle,
    Wifi,
    Bell,
    ExternalLink
} from "lucide-react";
import { ConditionBuilder } from "./ConditionBuilder";

interface PolicyEditorProps {
    policyId?: number;
    onClose?: () => void;
}

// Tab definitions
const TABS = [
    { id: "basic", label: "Basic Info", icon: <Shield className="h-4 w-4" /> },
    { id: "conditions", label: "Conditions", icon: <Zap className="h-4 w-4" /> },
    { id: "actions", label: "Actions", icon: <Clock className="h-4 w-4" /> },
    { id: "ab-test", label: "A/B Testing", icon: <Beaker className="h-4 w-4" /> },
];

/**
 * PolicyEditor Component.
 *
 * Comprehensive editor for network access policies.
 * Features tabs for Basic Info, Conditions, Actions, and A/B Testing.
 */
export function PolicyEditor({ policyId, onClose }: PolicyEditorProps) {
    const { activeTab, setActiveTab } = useTabs("basic");

    const [policy, setPolicy] = useState({
        name: "",
        slug: "",
        description: "",
        scope: "authorization",
        effect: "permit",
        priority: 50,
        is_active: true,
        ab_test_enabled: false,
        ab_test_percentage: 100,
        conditions: { id: "root", op: "AND" as const, rules: [] },
        actions: [] as string[],
    });

    const updateField = (field: string, value: unknown) => {
        setPolicy((prev) => ({ ...prev, [field]: value }));
    };

    // Auto-generate slug from name
    const handleNameChange = (name: string) => {
        updateField("name", name);
        if (!policyId) {
            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
            updateField("slug", slug);
        }
    };

    return (
        <div className="flex-1 space-y-6 p-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors"
                    >
                        <ArrowLeft className="h-5 w-5 text-gray-400" />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-white">
                            {policyId ? "Edit Policy" : "Create Policy"}
                        </h1>
                        <p className="text-gray-400 text-sm">
                            Define conditions and actions for access control
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="secondary" leftIcon={<Play className="h-4 w-4" />}>
                        Test Policy
                    </Button>
                    <Button variant="default" leftIcon={<Save className="h-4 w-4" />}>
                        Save Policy
                    </Button>
                </div>
            </div>

            {/* Tabs */}
            <Tabs
                tabs={TABS}
                defaultTab="basic"
                onChange={setActiveTab}
            />

            {/* Basic Info Tab */}
            <TabPanel value="basic" activeTab={activeTab}>
                <Card className="p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">Policy Details</h3>
                    <p className="text-gray-400 text-sm mb-6">Basic information about this policy rule</p>

                    <div className="space-y-4">
                        <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300">Policy Name</label>
                                <input
                                    value={policy.name}
                                    onChange={(e) => handleNameChange(e.target.value)}
                                    placeholder="e.g., Block VPN Access"
                                    className="w-full bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300">Slug (URL-safe ID)</label>
                                <input
                                    value={policy.slug}
                                    onChange={(e) => updateField("slug", e.target.value)}
                                    placeholder="block-vpn-access"
                                    className="w-full bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-300">Description</label>
                            <textarea
                                value={policy.description}
                                onChange={(e) => updateField("description", e.target.value)}
                                placeholder="Describe what this policy does..."
                                rows={3}
                                className="w-full bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div className="grid gap-4 md:grid-cols-3">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300">Scope</label>
                                <select
                                    value={policy.scope}
                                    onChange={(e) => updateField("scope", e.target.value)}
                                    className="w-full bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="authorization">Authorization</option>
                                    <option value="post_auth">Post-Auth</option>
                                    <option value="accounting">Accounting</option>
                                    <option value="coa">CoA (Change of Auth)</option>
                                </select>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300">Effect</label>
                                <select
                                    value={policy.effect}
                                    onChange={(e) => updateField("effect", e.target.value)}
                                    className="w-full bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    <option value="permit">✅ Permit</option>
                                    <option value="deny">❌ Deny</option>
                                    <option value="drop">⬛ Drop (Silent)</option>
                                </select>
                            </div>

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300">Priority (1 = highest)</label>
                                <input
                                    type="number"
                                    min={1}
                                    max={999}
                                    value={policy.priority}
                                    onChange={(e) => updateField("priority", parseInt(e.target.value) || 50)}
                                    className="w-full bg-[rgba(0,0,0,0.3)] border border-[rgba(255,255,255,0.1)] rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between rounded-lg border border-[rgba(255,255,255,0.1)] p-4 bg-[rgba(255,255,255,0.05)]">
                            <div>
                                <label className="text-sm font-medium text-white">Active</label>
                                <p className="text-sm text-gray-400">Enable or disable this policy rule</p>
                            </div>
                            <button
                                onClick={() => updateField("is_active", !policy.is_active)}
                                className={`relative w-12 h-6 rounded-full transition-colors ${policy.is_active ? "bg-indigo-600" : "bg-gray-600"
                                    }`}
                            >
                                <span
                                    className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${policy.is_active ? "left-7" : "left-1"
                                        }`}
                                />
                            </button>
                        </div>
                    </div>
                </Card>
            </TabPanel>

            {/* Conditions Tab */}
            <TabPanel value="conditions" activeTab={activeTab}>
                <Card className="p-6">
                    <h3 className="text-lg font-semibold text-white mb-2">Policy Conditions</h3>
                    <p className="text-gray-400 text-sm mb-6">
                        Define when this policy should be evaluated. Supports Device Type, GeoIP, and ML Risk.
                    </p>
                    <ConditionBuilder
                        value={policy.conditions}
                        onChange={(c) => updateField("conditions", c)}
                    />
                </Card>
            </TabPanel>

            {/* Actions Tab */}
            <TabPanel value="actions" activeTab={activeTab}>
                <Card className="p-6">
                    <h3 className="text-lg font-semibold text-white mb-2">Policy Actions</h3>
                    <p className="text-gray-400 text-sm mb-6">Actions to execute when policy matches</p>

                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {[
                            { id: "radius_reply", icon: CheckCircle, title: "RADIUS Reply", desc: "Inject attributes into Access-Accept" },
                            { id: "bandwidth_limit", icon: Zap, title: "Bandwidth Limit", desc: "Set upload/download speed limits" },
                            { id: "vlan_change", icon: Wifi, title: "VLAN Assignment", desc: "Assign user to specific VLAN" },
                            { id: "radius_coa", icon: XCircle, title: "Disconnect (CoA)", desc: "Force disconnect the session" },
                            { id: "notify_admin", icon: Bell, title: "Notify Admin", desc: "Send alert to administrators" },
                            { id: "exec_webhook", icon: ExternalLink, title: "Webhook", desc: "Call external API endpoint" },
                        ].map((action) => (
                            <button
                                key={action.id}
                                onClick={() => {
                                    const actions = policy.actions.includes(action.id)
                                        ? policy.actions.filter(a => a !== action.id)
                                        : [...policy.actions, action.id];
                                    updateField("actions", actions);
                                }}
                                className={`p-4 rounded-xl border text-left transition-all ${policy.actions.includes(action.id)
                                    ? "border-indigo-500 bg-[rgba(79,70,229,0.1)]"
                                    : "border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.05)]"
                                    }`}
                            >
                                <div className="flex items-center gap-3 mb-2">
                                    <action.icon className={`h-5 w-5 ${policy.actions.includes(action.id) ? "text-indigo-400" : "text-gray-400"
                                        }`} />
                                    <span className="font-medium text-white">{action.title}</span>
                                </div>
                                <p className="text-xs text-gray-400">{action.desc}</p>
                            </button>
                        ))}
                    </div>
                </Card>
            </TabPanel>

            {/* A/B Testing Tab */}
            <TabPanel value="ab-test" activeTab={activeTab}>
                <Card className="p-6">
                    <h3 className="text-lg font-semibold text-white mb-2">A/B Testing</h3>
                    <p className="text-gray-400 text-sm mb-6">Test this policy on a subset of users before full deployment</p>

                    <div className="space-y-6">
                        <div className="flex items-center justify-between rounded-lg border border-[rgba(255,255,255,0.1)] p-4 bg-[rgba(255,255,255,0.05)]">
                            <div>
                                <label className="text-sm font-medium text-white">Enable A/B Testing</label>
                                <p className="text-sm text-gray-400">Apply this policy to only a percentage of users</p>
                            </div>
                            <button
                                onClick={() => updateField("ab_test_enabled", !policy.ab_test_enabled)}
                                className={`relative w-12 h-6 rounded-full transition-colors ${policy.ab_test_enabled ? "bg-indigo-600" : "bg-gray-600"
                                    }`}
                            >
                                <span
                                    className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${policy.ab_test_enabled ? "left-7" : "left-1"
                                        }`}
                                />
                            </button>
                        </div>

                        {policy.ab_test_enabled && (
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-sm font-medium text-gray-300">Traffic Percentage</label>
                                        <Badge variant="info">{policy.ab_test_percentage}%</Badge>
                                    </div>
                                    <input
                                        type="range"
                                        min={1}
                                        max={100}
                                        value={policy.ab_test_percentage}
                                        onChange={(e) => updateField("ab_test_percentage", parseInt(e.target.value))}
                                        className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                                    />
                                    <p className="text-sm text-gray-400">
                                        {policy.ab_test_percentage}% of users will see this policy.
                                        The remaining {100 - policy.ab_test_percentage}% will be in the control group.
                                    </p>
                                </div>

                                <div className="rounded-lg bg-[rgba(0,0,0,0.3)] p-4 border border-[rgba(255,255,255,0.1)]">
                                    <h4 className="font-medium text-white mb-3">Test Metrics</h4>
                                    <div className="grid gap-4 md:grid-cols-3">
                                        <div>
                                            <p className="text-sm text-gray-400">Success Rate</p>
                                            <p className="text-2xl font-bold text-white">—</p>
                                        </div>
                                        <div>
                                            <p className="text-sm text-gray-400">Avg Latency</p>
                                            <p className="text-2xl font-bold text-white">—</p>
                                        </div>
                                        <div>
                                            <p className="text-sm text-gray-400">Sample Size</p>
                                            <p className="text-2xl font-bold text-white">—</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </Card>
            </TabPanel>
        </div>
    );
}

export default PolicyEditor;
