"use client";

import type { Column} from "@/components/ui/DataTable";
import { DataTable } from "@/components/ui/DataTable";
import { GlassCard } from "@/components/ui/GlassCard";
import { Modal } from "@/components/ui/Modal";
import type { FilterConfig} from "@/components/ui/SearchFilter";
import { SearchFilter } from "@/components/ui/SearchFilter";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/utils/api";
import {
    Ban,
    CheckCircle2,
    Clock,
    Globe,
    Network,
    Plus,
    Shield,
    ShieldCheck,
    Wifi,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

// ==============================================================================
// TYPES
// ==============================================================================

interface IPRule {
    id: number;
    ip_address: string;
    rule_type: "blacklist" | "whitelist";
    description: string | null;
    applies_to_role: string | null;
    is_active: boolean;
    created_at: string;
    created_by: string | null;
}

interface MACRule {
    id: number;
    mac_address: string;
    rule_type: "blacklist" | "whitelist";
    reason: string | null;
    username: string | null;
    description: string | null;
    is_active: boolean;
    expires_at: string | null;
    created_at: string;
    created_by: string | null;
}

interface Stats {
    total_ip_rules: number;
    active_ip_blacklist: number;
    active_ip_whitelist: number;
    total_mac_rules: number;
    active_mac_blacklist: number;
    active_mac_whitelist: number;
}

type TabType = "ip" | "mac";
type RuleType = "blacklist" | "whitelist" | "";

// ==============================================================================
// MAIN PAGE
// ==============================================================================

export default function DeviceAccessPage() {
    const { showSuccess, showError } = useToast();

    // State
    const [activeTab, setActiveTab] = useState<TabType>("ip");
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<Stats | null>(null);

    // IP Rules
    const [ipRules, setIpRules] = useState<IPRule[]>([]);
    const [ipSearch, setIpSearch] = useState("");
    const [ipTypeFilter, setIpTypeFilter] = useState<RuleType>("");

    // MAC Rules
    const [macRules, setMacRules] = useState<MACRule[]>([]);
    const [macSearch, setMacSearch] = useState("");
    const [macTypeFilter, setMacTypeFilter] = useState<RuleType>("");

    // Modal
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalType, setModalType] = useState<"ip" | "mac">("ip");
    const [formData, setFormData] = useState({
        ip_address: "",
        mac_address: "",
        rule_type: "blacklist" as RuleType,
        description: "",
        reason: "",
        username: "",
        expires_at: "",
    });

    // ==============================================================================
    // FETCH DATA
    // ==============================================================================

    const fetchStats = useCallback(async () => {
        try {
            const res = await apiFetch<{ data: Stats }>("/device-access/stats");
            setStats(res.data);
        } catch {
            console.error("Failed to fetch stats");
        }
    }, []);

    const fetchIPRules = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (ipTypeFilter) params.append("rule_type", ipTypeFilter);
            const url = `/device-access/ip${params.toString() ? `?${params}` : ""}`;
            const res = await apiFetch<{ data: IPRule[] }>(url);
            setIpRules(res.data || []);
        } catch {
            showError("Failed to load IP rules");
        } finally {
            setLoading(false);
        }
    }, [ipTypeFilter, showError]);

    const fetchMACRules = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (macTypeFilter) params.append("rule_type", macTypeFilter);
            const url = `/device-access/mac${params.toString() ? `?${params}` : ""}`;
            const res = await apiFetch<{ data: MACRule[] }>(url);
            setMacRules(res.data || []);
        } catch {
            showError("Failed to load MAC rules");
        } finally {
            setLoading(false);
        }
    }, [macTypeFilter, showError]);

    useEffect(() => {
        fetchStats();
        if (activeTab === "ip") {
            fetchIPRules();
        } else {
            fetchMACRules();
        }
    }, [activeTab, fetchStats, fetchIPRules, fetchMACRules]);

    // ==============================================================================
    // HANDLERS
    // ==============================================================================

    const openCreateModal = (type: "ip" | "mac") => {
        setModalType(type);
        setFormData({
            ip_address: "",
            mac_address: "",
            rule_type: "blacklist",
            description: "",
            reason: "",
            username: "",
            expires_at: "",
        });
        setIsModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (modalType === "ip") {
                await apiFetch("/device-access/ip", {
                    method: "POST",
                    body: JSON.stringify({
                        ip_address: formData.ip_address,
                        rule_type: formData.rule_type,
                        description: formData.description || null,
                    }),
                });
                showSuccess("IP rule created", `${formData.ip_address} added to ${formData.rule_type}`);
                fetchIPRules();
            } else {
                await apiFetch("/device-access/mac", {
                    method: "POST",
                    body: JSON.stringify({
                        mac_address: formData.mac_address,
                        rule_type: formData.rule_type,
                        reason: formData.reason || null,
                        username: formData.username || null,
                        description: formData.description || null,
                        expires_at: formData.expires_at || null,
                    }),
                });
                showSuccess("MAC rule created", `${formData.mac_address} added to ${formData.rule_type}`);
                fetchMACRules();
            }
            fetchStats();
            setIsModalOpen(false);
        } catch (err) {
            showError("Failed to create rule", (err as Error).message);
        }
    };

    const handleDeleteIP = async (rule: IPRule) => {
        if (!confirm(`Delete IP rule for ${rule.ip_address}?`)) return;
        try {
            await apiFetch(`/device-access/ip/${rule.id}`, { method: "DELETE" });
            showSuccess("IP rule deleted");
            fetchIPRules();
            fetchStats();
        } catch (err) {
            showError("Failed to delete", (err as Error).message);
        }
    };

    const handleDeleteMAC = async (rule: MACRule) => {
        if (!confirm(`Delete MAC rule for ${rule.mac_address}?`)) return;
        try {
            await apiFetch(`/device-access/mac/${rule.id}`, { method: "DELETE" });
            showSuccess("MAC rule deleted");
            fetchMACRules();
            fetchStats();
        } catch (err) {
            showError("Failed to delete", (err as Error).message);
        }
    };

    // ==============================================================================
    // FILTER DATA
    // ==============================================================================

    const filteredIPRules = ipRules.filter(
        (r) =>
            r.ip_address.toLowerCase().includes(ipSearch.toLowerCase()) ||
            r.description?.toLowerCase().includes(ipSearch.toLowerCase())
    );

    const filteredMACRules = macRules.filter(
        (r) =>
            r.mac_address.toLowerCase().includes(macSearch.toLowerCase()) ||
            r.username?.toLowerCase().includes(macSearch.toLowerCase()) ||
            r.reason?.toLowerCase().includes(macSearch.toLowerCase())
    );

    // ==============================================================================
    // COLUMNS
    // ==============================================================================

    const ipColumns: Column<IPRule>[] = [
        { header: "IP Address", accessorKey: "ip_address" },
        {
            header: "Type",
            cell: (r) => (
                <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${r.rule_type === "blacklist"
                            ? "bg-rose-500/10 text-rose-400"
                            : "bg-emerald-500/10 text-emerald-400"
                        }`}
                >
                    {r.rule_type === "blacklist" ? "🚫 Blacklist" : "✅ Whitelist"}
                </span>
            ),
        },
        { header: "Description", accessorKey: "description" },
        {
            header: "Status",
            cell: (r) =>
                r.is_active ? (
                    <span className="text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Active
                    </span>
                ) : (
                    <span className="text-gray-500">Inactive</span>
                ),
        },
        {
            header: "Created",
            cell: (r) => new Date(r.created_at).toLocaleDateString(),
        },
    ];

    const macColumns: Column<MACRule>[] = [
        { header: "MAC Address", accessorKey: "mac_address" },
        {
            header: "Type",
            cell: (r) => (
                <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${r.rule_type === "blacklist"
                            ? "bg-rose-500/10 text-rose-400"
                            : "bg-emerald-500/10 text-emerald-400"
                        }`}
                >
                    {r.rule_type === "blacklist" ? "🚫 Blacklist" : "✅ Whitelist"}
                </span>
            ),
        },
        { header: "Username", accessorKey: "username" },
        { header: "Reason", accessorKey: "reason" },
        {
            header: "Expires",
            cell: (r) =>
                r.expires_at ? (
                    <span className="flex items-center gap-1 text-amber-400">
                        <Clock className="w-3 h-3" />
                        {new Date(r.expires_at).toLocaleDateString()}
                    </span>
                ) : (
                    <span className="text-gray-500">Never</span>
                ),
        },
        {
            header: "Status",
            cell: (r) =>
                r.is_active ? (
                    <span className="text-emerald-400">Active</span>
                ) : (
                    <span className="text-gray-500">Inactive</span>
                ),
        },
    ];

    const filterConfigs: FilterConfig[] = [
        {
            key: "rule_type",
            label: "Rule Type",
            options: [
                { label: "Blacklist", value: "blacklist" },
                { label: "Whitelist", value: "whitelist" },
            ],
        },
    ];

    // ==============================================================================
    // RENDER
    // ==============================================================================

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div>
                <h1
                    className="text-2xl font-bold tracking-tight flex items-center gap-3"
                    style={{ color: "var(--color-foreground)" }}
                >
                    <Shield className="w-7 h-7" style={{ color: "var(--color-primary)" }} />
                    Device Access Control
                </h1>
                <p className="text-sm mt-1" style={{ color: "var(--color-foreground-muted)" }}>
                    Manage IP and MAC address blacklist/whitelist rules
                </p>
            </div>

            {/* Stats Cards */}
            {stats && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <GlassCard className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-rose-500/10">
                            <Ban className="w-5 h-5 text-rose-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold" style={{ color: "var(--color-foreground)" }}>
                                {stats.active_ip_blacklist}
                            </p>
                            <p className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                                IP Blacklist
                            </p>
                        </div>
                    </GlassCard>
                    <GlassCard className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-emerald-500/10">
                            <ShieldCheck className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold" style={{ color: "var(--color-foreground)" }}>
                                {stats.active_ip_whitelist}
                            </p>
                            <p className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                                IP Whitelist
                            </p>
                        </div>
                    </GlassCard>
                    <GlassCard className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-rose-500/10">
                            <Wifi className="w-5 h-5 text-rose-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold" style={{ color: "var(--color-foreground)" }}>
                                {stats.active_mac_blacklist}
                            </p>
                            <p className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                                MAC Blacklist
                            </p>
                        </div>
                    </GlassCard>
                    <GlassCard className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-emerald-500/10">
                            <Network className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold" style={{ color: "var(--color-foreground)" }}>
                                {stats.active_mac_whitelist}
                            </p>
                            <p className="text-xs" style={{ color: "var(--color-foreground-muted)" }}>
                                MAC Whitelist
                            </p>
                        </div>
                    </GlassCard>
                </div>
            )}

            {/* Tab Navigation */}
            <div className="flex gap-2">
                <button
                    onClick={() => setActiveTab("ip")}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === "ip"
                            ? "bg-[var(--color-primary)] text-white shadow-lg"
                            : "bg-[var(--color-background-secondary)] border border-[var(--color-border)] hover:border-[var(--color-primary)]"
                        }`}
                    style={{
                        color: activeTab === "ip" ? "white" : "var(--color-foreground)",
                        boxShadow: activeTab === "ip" ? "0 4px 14px -2px var(--color-primary-glow)" : undefined,
                    }}
                >
                    <Globe className="w-4 h-4" />
                    IP Rules
                </button>
                <button
                    onClick={() => setActiveTab("mac")}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${activeTab === "mac"
                            ? "bg-[var(--color-primary)] text-white shadow-lg"
                            : "bg-[var(--color-background-secondary)] border border-[var(--color-border)] hover:border-[var(--color-primary)]"
                        }`}
                    style={{
                        color: activeTab === "mac" ? "white" : "var(--color-foreground)",
                        boxShadow: activeTab === "mac" ? "0 4px 14px -2px var(--color-primary-glow)" : undefined,
                    }}
                >
                    <Wifi className="w-4 h-4" />
                    MAC Rules
                </button>
            </div>

            {/* Tables */}
            {activeTab === "ip" ? (
                <DataTable
                    title="IP Access Rules"
                    data={filteredIPRules}
                    columns={ipColumns}
                    loading={loading}
                    onRefresh={fetchIPRules}
                    onCreate={() => openCreateModal("ip")}
                    onDelete={handleDeleteIP}
                    emptyIcon={<Globe className="w-10 h-10" style={{ color: "var(--color-foreground-muted)" }} />}
                    emptyTitle="No IP rules found"
                    emptyDescription="Add your first IP blacklist or whitelist rule"
                    searchComponent={
                        <SearchFilter
                            searchPlaceholder="Search IP address..."
                            searchValue={ipSearch}
                            onSearchChange={setIpSearch}
                            filters={filterConfigs}
                            filterValues={{ rule_type: ipTypeFilter }}
                            onFilterChange={(key, val) => {
                                if (key === "rule_type") setIpTypeFilter(val as RuleType);
                            }}
                            onClearAll={() => {
                                setIpSearch("");
                                setIpTypeFilter("");
                            }}
                        />
                    }
                />
            ) : (
                <DataTable
                    title="MAC Access Rules"
                    data={filteredMACRules}
                    columns={macColumns}
                    loading={loading}
                    onRefresh={fetchMACRules}
                    onCreate={() => openCreateModal("mac")}
                    onDelete={handleDeleteMAC}
                    emptyIcon={<Wifi className="w-10 h-10" style={{ color: "var(--color-foreground-muted)" }} />}
                    emptyTitle="No MAC rules found"
                    emptyDescription="Add your first MAC blacklist or whitelist rule"
                    searchComponent={
                        <SearchFilter
                            searchPlaceholder="Search MAC, username, reason..."
                            searchValue={macSearch}
                            onSearchChange={setMacSearch}
                            filters={filterConfigs}
                            filterValues={{ rule_type: macTypeFilter }}
                            onFilterChange={(key, val) => {
                                if (key === "rule_type") setMacTypeFilter(val as RuleType);
                            }}
                            onClearAll={() => {
                                setMacSearch("");
                                setMacTypeFilter("");
                            }}
                        />
                    }
                />
            )}

            {/* Create Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={`Add ${modalType === "ip" ? "IP" : "MAC"} Rule`}
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    {modalType === "ip" ? (
                        <div>
                            <label className="block text-sm font-medium mb-1">IP Address / CIDR</label>
                            <input
                                type="text"
                                required
                                placeholder="e.g., 192.168.1.100 or 10.0.0.0/8"
                                className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                                style={{
                                    backgroundColor: "var(--color-background-secondary)",
                                    borderColor: "var(--color-border)",
                                    color: "var(--color-foreground)",
                                }}
                                value={formData.ip_address}
                                onChange={(e) => setFormData({ ...formData, ip_address: e.target.value })}
                            />
                        </div>
                    ) : (
                        <>
                            <div>
                                <label className="block text-sm font-medium mb-1">MAC Address</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g., AA:BB:CC:DD:EE:FF"
                                    className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                                    style={{
                                        backgroundColor: "var(--color-background-secondary)",
                                        borderColor: "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }}
                                    value={formData.mac_address}
                                    onChange={(e) => setFormData({ ...formData, mac_address: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Username (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="Associated username"
                                    className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                                    style={{
                                        backgroundColor: "var(--color-background-secondary)",
                                        borderColor: "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }}
                                    value={formData.username}
                                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Reason</label>
                                <input
                                    type="text"
                                    placeholder="Reason for this rule"
                                    className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                                    style={{
                                        backgroundColor: "var(--color-background-secondary)",
                                        borderColor: "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }}
                                    value={formData.reason}
                                    onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Expires At (Optional)</label>
                                <input
                                    type="datetime-local"
                                    className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm"
                                    style={{
                                        backgroundColor: "var(--color-background-secondary)",
                                        borderColor: "var(--color-border)",
                                        color: "var(--color-foreground)",
                                    }}
                                    value={formData.expires_at}
                                    onChange={(e) => setFormData({ ...formData, expires_at: e.target.value })}
                                />
                            </div>
                        </>
                    )}

                    {/* Rule Type Toggle */}
                    <div>
                        <label className="block text-sm font-medium mb-2">Rule Type</label>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setFormData({ ...formData, rule_type: "blacklist" })}
                                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${formData.rule_type === "blacklist"
                                        ? "border-rose-500 bg-rose-500/10 text-rose-400"
                                        : "border-[var(--color-border)] hover:border-rose-500/50"
                                    }`}
                                style={{
                                    color: formData.rule_type === "blacklist" ? undefined : "var(--color-foreground-muted)",
                                }}
                            >
                                <Ban className="w-4 h-4" />
                                Blacklist
                            </button>
                            <button
                                type="button"
                                onClick={() => setFormData({ ...formData, rule_type: "whitelist" })}
                                className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${formData.rule_type === "whitelist"
                                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-400"
                                        : "border-[var(--color-border)] hover:border-emerald-500/50"
                                    }`}
                                style={{
                                    color: formData.rule_type === "whitelist" ? undefined : "var(--color-foreground-muted)",
                                }}
                            >
                                <ShieldCheck className="w-4 h-4" />
                                Whitelist
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Description</label>
                        <textarea
                            placeholder="Optional description"
                            rows={2}
                            className="w-full px-3 py-2.5 rounded-xl border outline-none transition-all text-sm resize-none"
                            style={{
                                backgroundColor: "var(--color-background-secondary)",
                                borderColor: "var(--color-border)",
                                color: "var(--color-foreground)",
                            }}
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        />
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end gap-3 pt-4">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 text-sm rounded-xl hover:bg-white/5 transition-colors"
                            style={{ color: "var(--color-foreground-muted)" }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all"
                            style={{
                                background: "var(--gradient-primary)",
                                color: "white",
                            }}
                        >
                            <Plus className="w-4 h-4" />
                            Create Rule
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
